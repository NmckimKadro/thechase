/**
 * The home screen (`#home`): the screen the game opens on. A tile board: the
 * next race (or a career to start) as the big red tile with the one main
 * button, then a tile per place to go, each showing its one number. Built from
 * `homeView` in `src/ui/home.ts`; every tap goes back to `game.ts` through
 * `HomeActions`.
 */
import type { Career } from '../career/career';
import { RACE_LENGTH_NAMES, type RaceLength } from '../data/race-length';
import type { Difficulty } from '../sim';
import { pos, type Track } from '../sim/track';
import { activeBody, carNumber, PLAYER } from '../data/roster';
import { drawPreview, sponsorLivery } from '../render/cars';
import { homeView, type HomeTileId } from '../ui/home';
import { color } from '../ui/tokens';
import { logoBadge } from './logo-view';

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

/** The track from above, like the race minimap, with a dot at the start line. */
function fit(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const r = c.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  const d = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * d);
  c.height = Math.round(r.height * d);
  return c.getContext('2d');
}

function drawOval(c: HTMLCanvasElement, track: Track) {
  const g = fit(c);
  if (!g) return;
  const d = window.devicePixelRatio || 1;
  const pad = track.laneWidth * track.lanes;
  const w = track.straight + 2 * track.radius + 2 * pad;
  const ht = 2 * track.radius + 2 * pad;
  const u = Math.min(c.width / w, c.height / ht);
  g.translate(c.width / 2, c.height / 2);
  g.lineJoin = 'round';
  const path = () => {
    g.beginPath();
    for (let i = 0; i <= 96; i++) {
      const [x, y] = pos(track, (track.length * i) / 96, 0);
      if (i === 0) g.moveTo(x * u, y * u);
      else g.lineTo(x * u, y * u);
    }
    g.closePath();
  };
  path();
  g.strokeStyle = color.track;
  g.lineWidth = pad * 1.4 * u;
  g.stroke();
  path();
  g.strokeStyle = color.lineStrong;
  g.lineWidth = pad * 0.7 * u;
  g.stroke();
  const [x, y] = pos(track, track.straight * 0.5, 0);
  g.fillStyle = color.flag;
  g.beginPath();
  g.arc(x * u, y * u, Math.max(3 * d, pad * 0.45 * u), 0, Math.PI * 2);
  g.fill();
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
    const row = h('div', 'home-pick');
    row.append(h('span', 'home-pick-label px', label), seg);
    return row;
  }

  function render(
    career: Career | null,
    o: {
      tutorialDone: boolean;
      difficulty: Difficulty;
      length: RaceLength;
      /** The quick race menu's track, drawn on the tile before a career starts. */
      quickTrack: Track;
    },
  ) {
    const v = homeView(career, o.tutorialDone);
    const draws: (() => void)[] = [];
    observers.forEach((o) => o.disconnect());
    observers = [];
    const top = h(
      'header',
      'home-top',
      h('p', 'brand px', h('i', 'checker'), 'The Chase'),
      h('p', 'home-where', v.series ? h('b', 'px', v.series) : null, v.sub),
      v.quickButton
        ? button('ghost px home-settings', ['Quick race'], () => actions.open('quick'))
        : null,
      button('ghost px home-settings', ['Settings'], actions.settings),
    );

    const hero = h('section', 'home-hero');
    const hv = v.hero;
    if (hv.kind === 'learn') {
      hero.append(
        h('span', 'eyebrow', 'First time here'),
        h('h1', 'px', 'Learn to drive'),
        h('p', '', 'A short race teaches Gas, Brake, the draft and changing lanes.'),
        h('div', 'grow'),
        button('go px', ['Learn to drive'], actions.learn),
        button('link', ['Skip it and start a career'], actions.newCareer),
      );
    } else if (hv.kind === 'start') {
      hero.append(
        h('span', 'eyebrow', 'Career'),
        h('h1', 'px', 'Start a career'),
        h('p', '', 'The Regional Tour, a small team and 50 Chase Cash.'),
        h('div', 'grow'),
        picker('Difficulty', DIFFICULTIES, o.difficulty, actions.difficulty),
        picker(
          'Race length',
          LENGTHS.map((l): [RaceLength, string] => [l, RACE_LENGTH_NAMES[l]]),
          o.length,
          actions.length,
        ),
        button('go px', ['Start career'], actions.newCareer),
      );
    } else if (hv.kind === 'race') {
      const oval = artFrame('home-oval', (c) => drawOval(c, hv.track), observers);
      hero.append(
        h('span', 'eyebrow', 'Next race'),
        h('h1', 'px', hv.name),
        oval.frame,
        h('p', 'home-detail', hv.detail),
        hv.note
          ? h('p', 'home-goal', h('b', '', 'Deals open '), hv.note)
          : h('p', 'home-goal', h('b', '', 'Goal '), hv.goal),
        button('go px', ['Race'], actions.race),
      );
      draws.push(oval.draw);
    } else {
      hero.append(
        h('span', 'eyebrow', 'Season over'),
        h('h1', 'px', hv.title),
        h('p', '', hv.line),
        h('div', 'grow'),
        button('go px', ['Pick your team'], () => actions.open('teams')),
      );
    }

    const grid = h('nav', 'home-tiles');
    grid.setAttribute('aria-label', 'Menu');
    for (const t of v.tiles) {
      const kids: Kids = [h('span', 'eyebrow', t.label)];
      if (t.car) {
        // The signed sponsor: its logo and name above the car it paints.
        const sp = PLAYER.sponsor;
        const band = h(
          'div',
          'home-sponsor',
          logoBadge(sp, 40, { round: true }),
          h('b', 'px', sp.name),
        );
        kids.push(band);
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
        kids.push(car.frame);
        draws.push(car.draw);
      } else {
        if (t.id === 'quick' && !career) {
          const oval = artFrame('home-car', (c) => drawOval(c, o.quickTrack), observers);
          kids.push(oval.frame);
          draws.push(oval.draw);
        }
        kids.push(h('b', 'px num', t.value));
      }
      kids.push(h('span', 'sub', t.sub));
      const art = t.car || (t.id === 'quick' && !career);
      const cls = ['tile', t.id === 'quick' ? 'quick' : '', t.hot ? 'hot' : '', art ? 'car' : '']
        .filter(Boolean)
        .join(' ');
      const tile = button(cls, kids, () => actions.open(t.id));
      tile.dataset.tile = t.id;
      grid.append(tile);
    }
    card.classList.toggle('fresh', !career);
    card.replaceChildren(top, h('div', 'home-board', hero, grid));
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
