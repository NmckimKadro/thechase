/**
 * The home screen (`#home`): the screen the game opens on, laid out like
 * Retro Bowl's with a racing spin. Top bar (money, title, year), the schedule
 * strip (last race, next, the one after; opens Schedule), the standings box
 * (opens Standings), fans, the sponsor's car (opens Deals) and the driver's
 * stars (opens Garage), then the buttons: Settings, Garage, Record, Quick race
 * and Race. Built from `homeView` in `src/ui/home.ts`; every tap goes back to
 * `game.ts` through `HomeActions`.
 */
import type { Career } from '../career/career';
import { RACE_LENGTH_NAMES, type RaceLength } from '../data/race-length';
import type { Difficulty } from '../sim';
import { activeBody, carNumber, PLAYER } from '../data/roster';
import { drawPreview, sponsorLivery } from '../render/cars';
import { homeView, type HomeTileId } from '../ui/home';
import { logoBadge } from './logo-view';
import { starRow } from './hub-view';
import { makeBadge } from '../ui/make-badge';
import { shortName } from '../ui/teams';

export interface HomeActions {
  race(): void;
  learn(): void;
  newCareer(): void;
  /** Open a hub tab or the quick race menu. */
  open(tile: HomeTileId): void;
  settings(): void;
  difficulty(d: Difficulty): void;
  length(l: RaceLength): void;
}

type Kids = (Node | string | null | false)[];

function h(tag: string, cls: string, ...kids: Kids): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

function button(cls: string, kids: Kids, onClick: () => void): HTMLButtonElement {
  const b = h('button', cls, ...kids) as HTMLButtonElement;
  b.addEventListener('click', onClick);
  return b;
}

const DIFFICULTIES: [Difficulty, string][] = [
  ['rookie', 'Rookie'],
  ['pro', 'Pro'],
  ['legend', 'Legend'],
];
const LENGTHS: RaceLength[] = ['short', 'medium', 'long'];

/** Sizes a canvas's drawing buffer to its box on screen. */
function fit(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const r = c.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  const d = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * d);
  c.height = Math.round(r.height * d);
  return c.getContext('2d');
}

/**
 * A canvas in a frame. The frame is the flex item and takes the space the
 * tile gives it; the canvas sits on top of it at exactly that size, so the
 * drawing buffer never feeds back into the layout (which squashed the art on
 * iOS). `draw` runs again whenever the frame changes size.
 */
function artFrame(cls: string, draw: (c: HTMLCanvasElement) => void, observers: ResizeObserver[]) {
  const frame = h('div', `art-frame ${cls}`);
  frame.setAttribute('aria-hidden', 'true');
  const c = document.createElement('canvas');
  frame.append(c);
  let last = '';
  const redraw = () => {
    const r = frame.getBoundingClientRect();
    const key = `${Math.round(r.width)}x${Math.round(r.height)}x${window.devicePixelRatio}`;
    if (key === last) return;
    last = key;
    draw(c);
  };
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(redraw);
    ro.observe(frame);
    observers.push(ro);
  }
  return { frame, draw: redraw };
}

export function createHomeView(card: HTMLElement, actions: HomeActions) {
  let drawn: (() => void) | null = null;
  let observers: ResizeObserver[] = [];

  function picker<T extends string>(
    label: string,
    options: [T, string][],
    current: T,
    pick: (v: T) => void,
  ): HTMLElement {
    const seg = h('div', 'seg three compact');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', label);
    for (const [v, text] of options) {
      const b = button('', [h('b', 'px', text)], () => pick(v));
      b.setAttribute('aria-pressed', String(v === current));
      seg.append(b);
    }
    return seg;
  }

  function render(
    career: Career | null,
    o: {
      tutorialDone: boolean;
      difficulty: Difficulty;
      length: RaceLength;
    },
  ) {
    const v = homeView(career, o.tutorialDone);
    const draws: (() => void)[] = [];
    observers.forEach((o) => o.disconnect());
    observers = [];
    const hv = v.hero;
    const SVGNS = 'http://www.w3.org/2000/svg';
    const wrench = () => {
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const p = document.createElementNS(SVGNS, 'path');
      // A spanner: open jaw top right, handle down to the bottom left.
      p.setAttribute(
        'd',
        'M15.5 2a6 6 0 0 0-5.6 8.1L2.6 17.4a2 2 0 0 0 0 2.8l1.2 1.2a2 2 0 0 0 2.8 0l7.3-7.3A6 6 0 0 0 22 8.5l-3.6 3.6-3.9-1-1-3.9L17.1 3.6A6 6 0 0 0 15.5 2z',
      );
      svg.append(p);
      return svg;
    };
    const top = h(
      'header',
      'home-top',
      v.money ? h('p', 'chip px', v.money) : h('span', 'chip-spacer'),
      v.team
        ? h(
            'h1',
            'home-title team px',
            h('i', 'flag'),
            makeBadge(v.team.make, 26),
            h('span', '', v.team.name),
            h('i', 'flag'),
          )
        : h('h1', 'home-title px', h('i', 'flag'), h('span', '', 'The Chase'), h('i', 'flag')),
      v.year ? h('p', 'chip px', v.year) : h('span', 'chip-spacer'),
    );

    // The strip: last race, next race, the one after, on a line.
    const strip = h('section', 'home-strip');
    if (v.strip.length) {
      const line = h('div', 'strip-line');
      const nodes = h('div', 'strip-nodes');
      const doneTo = v.strip.findIndex((n) => n.state !== 'done');
      // The red runs to the last race run and fades out toward the next.
      const third = 100 / v.strip.length;
      const done = doneTo < 0 ? 110 : doneTo === 0 ? 0 : doneTo * third + third / 2;
      line.style.setProperty('--done', `${done}%`);
      for (const n of v.strip) {
        nodes.append(
          h(
            'div',
            `strip-node ${n.state}`,
            h('span', 'label px', n.label),
            h('b', 'name px', n.state === 'done' ? n.name : `at ${n.name}`),
            h('i', 'dot'),
            h('span', 'result px', n.result ?? ''),
          ),
        );
      }
      strip.append(line, nodes);
      const go = button('strip-hit', [], () => actions.open('schedule'));
      go.setAttribute('aria-label', 'Schedule');
      go.dataset.tile = 'schedule';
      strip.append(go);
    } else {
      strip.classList.add('welcome');
      strip.append(
        h('span', 'label px', hv.kind === 'learn' ? 'First time here' : 'Career'),
        h('b', 'name px', hv.kind === 'learn' ? 'Learn to drive' : 'Start a career'),
        h(
          'span',
          'result',
          hv.kind === 'learn'
            ? 'A short race teaches Gas, Brake, the draft and changing lanes.'
            : 'The Regional Tour, a small team and 50 Chase Cash.',
        ),
      );
    }

    const box = (cls: string, title: string, ...kids: Kids) =>
      h('div', `box ${cls}`, h('span', 'box-title px', title), ...kids);

    const mid = h('div', 'home-mid');
    if (v.table) {
      const t = h('table', 'mini-table');
      for (const r of v.table.rows) {
        const tr = h(
          'tr',
          r.me ? 'me' : '',
          h('td', 'pos px', r.pos ? String(r.pos) : '-'),
          h('td', 'make', r.team ? makeBadge(r.team.make, 14) : ''),
          h('td', 'name px', r.name, r.team ? h('small', 'team', shortName(r.team.name)) : null),
          h('td', 'pts px', String(r.points)),
        );
        t.append(tr);
      }
      const sb = button(
        'box-btn',
        [box('standings', v.table.title, h('span', 'box-col px', 'Pts'), t)],
        () => actions.open('standings'),
      );
      sb.dataset.tile = 'standings';
      mid.append(sb);
    } else {
      mid.append(
        box(
          'setup',
          'Your career',
          h('span', 'pick-label px', 'Difficulty'),
          picker('Difficulty', DIFFICULTIES, o.difficulty, actions.difficulty),
          h('span', 'pick-label px', 'Length'),
          picker(
            'Race length',
            LENGTHS.map((l): [RaceLength, string] => [l, RACE_LENGTH_NAMES[l]]),
            o.length,
            actions.length,
          ),
        ),
      );
    }

    const side = h('div', v.fans ? 'home-side' : 'home-side solo');
    if (v.fans) {
      const bar = h('div', 'fan-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `${v.fans.pct}% fan support`);
      // Lights come on a whole segment at a time, like a shift light.
      bar.style.setProperty('--pct', `${Math.ceil(v.fans.pct / 10) * 10}%`);
      bar.append(h('i', ''));
      side.append(box('fans', `Fans ${v.fans.pct}%`, bar, h('span', 'fan-count px', v.fans.count)));
    }
    const sp = PLAYER.sponsor;
    const car = artFrame(
      'home-car',
      (c) => {
        const g = fit(c);
        if (g)
          drawPreview(
            g,
            c.width,
            c.height,
            sponsorLivery(PLAYER.sponsor),
            carNumber(PLAYER.number),
            40,
            activeBody(),
          );
      },
      observers,
    );
    draws.push(car.draw);
    const sponsorBox = box(
      `sponsor${v.deal?.open ? ' hot' : ''}`,
      v.deal?.open ? 'Deals open' : 'Sponsor',
      car.frame,
      h(
        'div',
        'sponsor-name',
        h('span', 'sponsor-title', logoBadge(sp, 24, { round: true }), h('b', 'px', sp.name)),
        v.deal ? h('span', 'goal', v.deal.line) : null,
      ),
    );
    const row = h('div', 'side-row');
    if (career) {
      const deals = button('box-btn grow', [sponsorBox], () => actions.open('deals'));
      deals.dataset.tile = 'deals';
      const drv = button(
        'box-btn',
        [
          box(
            'driver',
            'Driver',
            h('span', 'plate px', `#${carNumber(PLAYER.number)}`),
            h('b', 'stars-num px', String(v.stars ?? 0)),
            starRow(v.stars ?? 0),
          ),
        ],
        () => actions.open('garage'),
      );
      row.append(deals, drv);
    } else {
      row.append(h('div', 'box-btn grow', sponsorBox));
    }
    side.append(row);
    mid.append(side);

    const bar = h('nav', 'home-buttons');
    bar.setAttribute('aria-label', 'Menu');
    const set = button('btn icon', [wrench()], actions.settings);
    set.setAttribute('aria-label', 'Settings');
    bar.append(set, h('span', 'grow'));
    for (const b of v.buttons) {
      const el = button('btn px', [b.label], () => actions.open(b.id));
      el.dataset.tile = b.id;
      bar.append(el);
    }
    const goLabel = v.needSponsor
      ? 'Pick your sponsor'
      : hv.kind === 'learn'
        ? 'Learn to drive'
        : hv.kind === 'start'
          ? 'Start career'
          : hv.kind === 'race'
            ? 'Race'
            : 'Pick your team';
    const goAct = v.needSponsor
      ? () => actions.open('sponsor')
      : hv.kind === 'learn'
        ? actions.learn
        : hv.kind === 'start'
          ? actions.newCareer
          : hv.kind === 'race'
            ? actions.race
            : () => actions.open('teams');
    const go = button('btn race px', [goLabel, h('i', 'arrow')], goAct);
    bar.append(go);

    card.classList.toggle('fresh', !career);
    card.replaceChildren(top, strip, mid, bar);
    drawn = () => draws.forEach((f) => f());
  }

  return {
    render,
    /** Draws the track and the car once the card is on screen and has a size. */
    shown() {
      drawn?.();
    },
  };
}
