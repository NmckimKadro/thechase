/**
 * Running order board, top left (see GAME_DESIGN.md, "Running order"). Always
 * shows the leader. Back in the pack it shows two cars ahead of you and two
 * behind, with gaps in seconds; near the front it shows the top five. Rows
 * slide when cars swap places.
 */
import type { MakeId } from '../data/makes';
import { makeBadge } from './make-badge';
import { carNumber, driverByNumber } from '../data/roster';
import { playerCar, runningOrder, type Car, type RaceState } from '../sim';

const ROW_HEIGHT = 20;
const AROUND = 2;
const TOP = 5;
/**
 * Seconds between reorders. Two cars side by side can swap places every few
 * ticks; without a pause the rows would be stuck mid-slide on top of each other.
 */
const REORDER_EVERY = 0.6;

export interface BoardRow {
  car: Car;
  position: number;
  /** Seconds to the player: negative for cars ahead, positive for cars behind. */
  gap: number;
  /** Whole laps between this car and the player: negative ahead, positive behind. */
  laps: number;
  isPlayer: boolean;
  /** A break in the list before this row. */
  gapBefore: boolean;
}

/** Which rows to show, in order. Pure, so it can be tested. */
export function boardRows(race: RaceState): BoardRow[] {
  const order = runningOrder(race);
  const P = playerCar(race);
  const me = order.indexOf(P);
  const speed = Math.max(P.v, 30);
  const row = (i: number, gapBefore: boolean): BoardRow | null => {
    const car = order[i];
    if (!car) return null;
    return {
      car,
      position: i + 1,
      gap: (P.s - car.s) / speed,
      laps: Math.trunc((P.s - car.s) / race.track.length),
      isPlayer: car === P,
      gapBefore,
    };
  };
  const picks: number[] = [];
  if (me < TOP) {
    // The top five, plus the car just behind you if you're fourth or fifth.
    for (let i = 0; i <= Math.max(TOP - 1, me + 1) && i < order.length; i++) picks.push(i);
  } else {
    picks.push(0);
    for (let i = Math.max(1, me - AROUND); i <= me + AROUND && i < order.length; i++) picks.push(i);
  }
  const rows: BoardRow[] = [];
  let last = -1;
  for (const i of picks) {
    const r = row(i, last >= 0 && i !== last + 1);
    if (r) rows.push(r);
    last = i;
  }
  return rows;
}

export function formatGap(r: BoardRow): string {
  if (r.isPlayer) return '';
  if (r.laps !== 0) {
    const n = Math.abs(r.laps);
    return `${r.laps < 0 ? '−' : '+'}${n} ${n === 1 ? 'lap' : 'laps'}`;
  }
  const g = Math.abs(r.gap);
  const text = g >= 10 ? g.toFixed(0) : g.toFixed(1);
  return r.gap < 0 ? `−${text}` : `+${text}`;
}

export interface Board {
  update(race: RaceState): void;
  /** Your place as the board shows it (it holds an order for a moment), or null before the first update. */
  shownPosition(): number | null;
}

/**
 * The running order board. `makeOf` gives a car's make for its badge (null
 * for none): the career passes each car's team make.
 */
export function createBoard(
  list: HTMLElement,
  makeOf: (num: string) => MakeId | null = () => null,
): Board {
  const rowsById = new Map<number, HTMLElement>();
  const prevTop = new Map<number, number>();
  let lastKey = '';
  let lastGapUpdate = 0;
  let lastReorder = -Infinity;
  let lastRace: RaceState | null = null;
  let shown: number | null = null;

  function rowEl(car: Car): HTMLElement {
    let el = rowsById.get(car.id);
    if (el) return el;
    const d = driverByNumber(car.num);
    el = document.createElement('li');
    el.className = 'board-row';
    const pos = document.createElement('span');
    pos.className = 'b-pos px';
    const chip = document.createElement('i');
    chip.className = 'b-chip';
    chip.style.backgroundColor = d?.sponsor.primary ?? 'currentColor';
    const num = document.createElement('span');
    num.className = 'b-num px';
    num.textContent = carNumber(car.num);
    const name = document.createElement('span');
    name.className = 'b-name';
    const make = makeOf(car.num);
    if (make) name.append(makeBadge(make, 10));
    name.append(car.isPlayer ? 'You' : (d?.last ?? `Car ${car.num}`));
    const gap = document.createElement('span');
    gap.className = 'b-gap px';
    el.append(pos, chip, num, name, gap);
    if (car.isPlayer) el.classList.add('me');
    rowsById.set(car.id, el);
    return el;
  }

  return {
    update(race) {
      // A new race reuses car ids with different drivers: start the rows over.
      if (race !== lastRace) {
        lastRace = race;
        rowsById.clear();
        prevTop.clear();
        list.replaceChildren();
        lastKey = '';
        lastGapUpdate = -1;
        lastReorder = -Infinity;
        shown = null;
      }
      const rows = boardRows(race);
      const key = rows.map((r) => `${r.car.id}:${r.gapBefore ? 1 : 0}`).join(',');
      const orderChanged = key !== lastKey;
      const now = race.clock;
      // Hold the last order (and its numbers) until the rows have finished sliding.
      if (orderChanged && now - lastReorder < REORDER_EVERY) return;
      if (!orderChanged && now - lastGapUpdate < 0.25) return;
      lastGapUpdate = now;

      if (orderChanged) {
        lastKey = key;
        lastReorder = now;
        const keep = new Set<HTMLElement>();
        let top = 0;
        rows.forEach((r) => {
          const el = rowEl(r.car);
          keep.add(el);
          el.classList.toggle('break', r.gapBefore);
          if (r.gapBefore) top += 4;
          // Slide from where the row was last frame (FLIP).
          const was = prevTop.get(r.car.id);
          if (was !== undefined && was !== top) {
            el.style.transition = 'none';
            el.style.transform = `translateY(${was - top}px)`;
            requestAnimationFrame(() => {
              el.style.transition = '';
              el.style.transform = '';
            });
          }
          prevTop.set(r.car.id, top);
          top += ROW_HEIGHT;
        });
        for (const el of [...list.children]) {
          if (el instanceof HTMLElement && !keep.has(el)) el.remove();
        }
        rows.forEach((r) => list.append(rowEl(r.car)));
        for (const id of [...prevTop.keys()]) {
          if (!rows.some((r) => r.car.id === id)) prevTop.delete(id);
        }
      }
      for (const r of rows) {
        const el = rowEl(r.car);
        const pos = el.children[0];
        const gap = el.children[4];
        if (pos) pos.textContent = String(r.position);
        if (gap) gap.textContent = formatGap(r);
        if (r.isPlayer) shown = r.position;
      }
    },
    shownPosition: () => shown,
  };
}
