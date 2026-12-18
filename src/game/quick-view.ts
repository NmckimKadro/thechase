/**
 * The Quick race screen, laid out like Retro Bowl's Exhibition Game (Nolan's
 * pick, 2026-12-08): your driver on the left (series and driver arrows, the
 * car in its paint, team, make and stars), length, field and difficulty in
 * the middle, and the track on the right with arrows through every track A
 * to Z. All drivers opens a grid of every team and its cars. The pure part is
 * src/ui/quick.ts; game.ts owns the settings and the race.
 */
import type { Difficulty, Track } from '../sim';
import { setupLabel } from '../ui/setup';
import type { Driver } from '../data/roster';
import type { Series } from '../data/tour';
import type { RaceLength } from '../data/race-length';
import type { MakeId } from '../data/makes';
import { drawPreview, sponsorLivery } from '../render/cars';
import { chaseTrack, pos } from '../chase/sim';
import { makeBadge } from '../ui/make-badge';
import { starRow } from './hub-view';
import type { FieldSize } from './settings';
import {
  DIFFICULTY_WORDS,
  kindWords,
  LENGTH_WORDS,
  TRACKS_AZ,
  driverTeam,
  fieldWords,
  quickDrivers,
  shortTrackName,
} from '../ui/quick';

const SVG = 'http://www.w3.org/2000/svg';
/** All drivers: three rows of three teams a page, so names and cars fit a phone. */
const PER_PAGE = 9;
/** Cars a cell holds (a regional tour's independents split into cells of four). */
const PER_CELL = 4;

export interface QuickState {
  series: Series;
  driver: Driver;
  track: Track;
  length: RaceLength;
  field: FieldSize;
  difficulty: Difficulty;
  /** Car setup, -2 (More low) to 2 (More high); `setupOk` is false on superspeedways and road courses. */
  setup: number;
  setupOk: boolean;
  /** Laps at this length, and where you'd start on the grid shown. */
  laps: number;
  start: number;
  /** Before the tutorial: the screen says a short race teaches the controls. */
  learn: boolean;
}

export interface QuickCallbacks {
  series(dir: 1 | -1): void;
  driver(dir: 1 | -1): void;
  pickDriver(num: string): void;
  track(dir: 1 | -1): void;
  length(dir: 1 | -1): void;
  field(dir: 1 | -1): void;
  difficulty(dir: 1 | -1): void;
  setup(dir: 1 | -1): void;
  back(): void;
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  ...kids: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null) e.append(k);
  return e;
}

/** A drawn triangle arrow button. */
function arrow(dir: 1 | -1, label: string, onClick: () => void, big = false): HTMLButtonElement {
  const b = h('button', `ghost qr-arrow${big ? ' big' : ''}`, h('i', dir < 0 ? 'tri l' : 'tri r'));
  b.setAttribute('aria-label', label);
  b.title = label;
  b.addEventListener('click', onClick);
  return b;
}

function stepper(
  label: string,
  value: Node | string,
  prev: () => void,
  next: () => void,
  cls = '',
  eyebrow: string | null = null,
): HTMLElement {
  return h(
    'div',
    `qr-stepper ${cls}`,
    arrow(-1, `Previous ${label}`, prev),
    h(
      'span',
      'qr-value px',
      eyebrow ? h('small', 'qr-label', eyebrow) : null,
      h('span', 'qr-text', value),
    ),
    arrow(1, `Next ${label}`, next),
  );
}

/** The car number on a plate in the car's own colors. */
export function numberPlate(d: Driver, cls = ''): HTMLElement {
  const p = h('b', `qr-plate px ${cls}`, d.number);
  p.style.background = d.sponsor.primary;
  p.style.color = d.sponsor.accent ?? d.sponsor.secondary;
  return p;
}

function carCanvas(d: Driver, body: Series['carClass']['id'], w: number, hgt: number) {
  const c = h('canvas', 'qr-car');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(w * dpr);
  c.height = Math.round(hgt * dpr);
  c.style.width = `${w}px`;
  c.style.height = `${hgt}px`;
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', `Car ${d.number}, ${d.sponsor.name}`);
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.scale(dpr, dpr);
    drawPreview(ctx, w, hgt, sponsorLivery(d.sponsor), d.number, 48, body);
  }
  return c;
}

/** The track's outline from above, like the minimap: ink, then white, then asphalt. */
const maps = new Map<string, { box: string; d: string; sw: number }>();
function outline(track: Track): { box: string; d: string; sw: number } {
  const hit = maps.get(track.id);
  if (hit) return hit;
  // The outline the race drives, as the race's minimap draws it.
  const t = chaseTrack(track);
  const pts: [number, number][] = [];
  for (let k = 0; k < 240; k++) {
    const p = pos(t, (k / 240) * t.len, 0);
    pts.push([p.x, -p.y]);
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0);
  const pad = span * 0.08;
  const out = {
    box: [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
      .map((n) => n.toFixed(1))
      .join(' '),
    d: `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`,
    sw: span / 14,
  };
  maps.set(track.id, out);
  return out;
}

function trackMap(track: Track): SVGSVGElement {
  const { box, d, sw } = outline(track);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('class', 'qr-map');
  svg.setAttribute('aria-hidden', 'true');
  for (const [cls, width] of [
    ['ink', sw * 1.6],
    ['wall', sw],
    ['road', sw * 0.6],
  ] as const) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', cls);
    p.setAttribute('stroke-width', width.toFixed(1));
    svg.append(p);
  }
  return svg;
}

export function createQuickView(card: HTMLElement, cb: QuickCallbacks) {
  const find = <T extends Element>(sel: string): T => {
    const e = card.querySelector<T>(sel);
    if (!e) throw new Error(`quick race: missing ${sel}`);
    return e;
  };
  const body = find<HTMLElement>('.quick-body');
  const allBtn = find<HTMLButtonElement>('#btn-all-drivers');
  const back = find<HTMLButtonElement>('#btn-menu-back');
  const title = find<HTMLElement>('.home-title span');
  const footPage = find<HTMLElement>('.qr-foot-page');
  let picking = false;
  /** The grid's page, and how many it has. */
  let page = 0;
  let pages = 1;
  let last: QuickState | null = null;

  function setPicking(on: boolean) {
    picking = on;
    // Open on the page with your driver.
    if (on && last) {
      const st = last;
      const at = cells(st).findIndex((c) => c.cars.includes(st.driver));
      page = Math.max(0, Math.floor(at / PER_PAGE));
    }
    card.classList.toggle('picking', on);
    title.textContent = on ? 'Pick a driver' : 'Quick race';
    if (last) render(last);
  }
  allBtn.addEventListener('click', () => setPicking(true));
  back.addEventListener('click', () => (picking ? setPicking(false) : cb.back()));

  function driverPanel(st: QuickState): HTMLElement {
    const d = st.driver;
    const team = driverTeam(st.series, d);
    return h(
      'section',
      'hub-panel qr-panel qr-driver',
      stepper(
        'series',
        st.series.name,
        () => cb.series(-1),
        () => cb.series(1),
        'qr-series',
      ),
      h(
        'div',
        'qr-hero',
        arrow(-1, 'Previous driver', () => cb.driver(-1), true),
        carCanvas(d, st.series.carClass.id, 190, 84),
        arrow(1, 'Next driver', () => cb.driver(1), true),
      ),
      h('p', 'qr-name', numberPlate(d), h('span', 'px', `${d.first} ${d.last}`)),
      starRow(d.rating),
      h(
        'p',
        'qr-team',
        team ? makeBadge(team.make, 14) : null,
        h('span', '', team ? team.name : 'Independent'),
      ),
    );
  }

  function optionsColumn(st: QuickState): HTMLElement {
    const [diff, diffNote] = DIFFICULTY_WORDS[st.difficulty];
    const opt = (label: string, value: string, dir: (d: 1 | -1) => void, note?: string) =>
      h(
        'section',
        'hub-panel qr-opt',
        h('small', 'qr-label', label),
        stepper(
          label.toLowerCase(),
          value,
          () => dir(-1),
          () => dir(1),
          'small',
        ),
        note ? h('small', 'qr-note', note) : null,
      );
    return h(
      'div',
      'qr-mid',
      opt('Length', LENGTH_WORDS[st.length], cb.length),
      opt('Field', fieldWords(st.series, st.field), cb.field),
      opt('Difficulty', diff, cb.difficulty, diffNote),
    );
  }

  function trackPanel(st: QuickState): HTMLElement {
    const t = st.track;
    const n = TRACKS_AZ.indexOf(t) + 1;
    const line = st.learn
      ? 'New here? A short race teaches you the controls.'
      : `${st.laps} laps. You start P${st.start}.`;
    return h(
      'section',
      'hub-panel qr-panel qr-track',
      stepper(
        'track',
        shortTrackName(t.name),
        () => cb.track(-1),
        () => cb.track(1),
        'qr-tname',
      ),
      trackMap(t),
      h('p', 'qr-facts', `${kindWords(t)} · ${t.miles} mi`),
      h('p', 'qr-line', line),
      h('p', 'qr-count px', n > 0 ? `${n} of ${TRACKS_AZ.length}` : ''),
      st.setupOk
        ? stepper(
            'setup',
            setupLabel(st.setup),
            () => cb.setup(-1),
            () => cb.setup(1),
            'small qr-setup',
            'Setup',
          )
        : h(
            'p',
            'qr-line',
            st.track.road ? 'No setups on a road course.' : 'No setups here: all draft.',
          ),
    );
  }

  /** Team cells for the grid: each team, then anyone without one, four cars a cell. */
  function cells(st: QuickState) {
    const list = quickDrivers(st.series);
    const out: { name: string; make: MakeId | null; cars: Driver[] }[] = [];
    for (const t of st.series.teams) {
      const cars = list.filter((d) => t.drivers.includes(d.number));
      if (cars.length) out.push({ name: t.name, make: t.make, cars });
    }
    const loose = list.filter((d) => !out.some((c) => c.cars.includes(d)));
    for (let i = 0; i < loose.length; i += PER_CELL) {
      out.push({ name: 'Independent', make: null, cars: loose.slice(i, i + PER_CELL) });
    }
    return out;
  }

  function grid(st: QuickState): HTMLElement {
    const all = cells(st);
    pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    page = Math.min(page, pages - 1);
    const wrap = h('div', 'qr-teams');
    for (const r of all.slice(page * PER_PAGE, (page + 1) * PER_PAGE)) {
      const cars = h('div', 'qr-cars');
      for (const d of r.cars) {
        const b = h('button', `qr-pick${d === st.driver ? ' on' : ''}`, numberPlate(d));
        b.setAttribute('aria-label', `${d.number} ${d.first} ${d.last}`);
        b.setAttribute('aria-pressed', String(d === st.driver));
        b.title = `${d.first} ${d.last}`;
        b.addEventListener('click', () => {
          cb.pickDriver(d.number);
          setPicking(false);
        });
        cars.append(b);
      }
      wrap.append(
        h(
          'div',
          'qr-teamcell',
          h('p', 'qr-tn', r.make ? makeBadge(r.make, 12) : null, h('span', '', r.name)),
          cars,
        ),
      );
    }
    return wrap;
  }

  /** The page stepper in the bottom row while picking. */
  function pager(st: QuickState) {
    footPage.replaceChildren(
      arrow(-1, 'Previous page', () => turn(-1)),
      h(
        'span',
        'qr-value px',
        h('small', 'qr-label', st.series.name),
        h('span', 'qr-text', `Page ${page + 1} of ${pages}`),
      ),
      arrow(1, 'Next page', () => turn(1)),
    );
  }
  function turn(dir: 1 | -1) {
    page = (page + dir + pages) % pages;
    if (last) render(last);
  }

  function render(st: QuickState) {
    last = st;
    body.replaceChildren(
      picking ? grid(st) : h('div', 'qr-cols', driverPanel(st), optionsColumn(st), trackPanel(st)),
    );
    if (picking) pager(st);
  }

  return {
    render,
    /** Back to the main view (the grid closes when the screen is left). */
    reset() {
      if (picking) setPicking(false);
    },
  };
}
