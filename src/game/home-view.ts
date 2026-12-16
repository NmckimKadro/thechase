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
import { faceArt } from './face-view';
import { wrenchIcon } from './screen-frame';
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

/** The sponsor goal, its pay ("+8 CC") kept on one line so the coin never sits alone. */
function goalLine(line: string): HTMLElement {
  const m = / (\+?[\d,]+ CC)$/.exec(line);
  if (!m) return h('span', 'goal', line);
  return h('span', 'goal', line.slice(0, m.index) + ' ', h('span', 'pay', m[1] ?? ''));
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
    if (hv.kind === 'season-over') {
      // The season's done: how it went and who wants you, in place of the rounds.
      strip.classList.add('welcome', 'summary');
      strip.append(
        h('span', 'label px', `Season ${hv.nextYear - 1} complete · ${hv.owner}`),
        h('b', 'name px', hv.title),
        h('span', 'result', hv.line),
      );
      const go = button('strip-hit', [], () => actions.open('schedule'));
      go.setAttribute('aria-label', 'Schedule');
      go.dataset.tile = 'schedule';
      strip.append(go);
    } else if (v.strip.length) {
      const line = h('div', 'strip-line');
      const nodes = h('div', 'strip-nodes');
      const doneTo = v.strip.findIndex((n) => n.state !== 'done');
      // The red runs to the last race run and fades out toward the next.
      const third = 100 / v.strip.length;
      const done = doneTo < 0 ? 110 : doneTo === 0 ? 0 : doneTo * third + third / 2;
      line.style.setProperty('--done', `${done}%`);
      for (const n of v.strip) {
        nodes.append(
          n.news
            ? h(
                'div',
                `strip-node ${n.state} news`,
                h('span', 'label px', n.news.by),
                h('span', 'quote', n.news.quote),
                h('i', 'dot'),
                h('span', 'result px', n.result ?? ''),
              )
            : h(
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
      const stars = v.table.col === 'stars';
      let prev: number | null = null;
      for (const r of v.table.rows) {
        // A dashed rule where the pylon skips places (the leader, then the cars around you).
        const skip = r.pos !== null && prev !== null && r.pos > prev + 1;
        prev = r.pos;
        const tr = h(
          'tr',
          [r.me ? 'me' : '', skip ? 'skip' : ''].join(' ').trim(),
          h('td', 'pos px', r.pos ? String(r.pos) : '-'),
          h('td', 'make', r.team ? makeBadge(r.team.make, 14) : ''),
          // A pylon shows last names; the team follows when the row has room for it.
          h(
            'td',
            'name px',
            h('span', '', r.name.replace(/^\S+\. /, '')),
            r.team ? h('small', 'team', shortName(r.team.name)) : null,
          ),
          h('td', 'pts px', stars ? r.stars.toFixed(1) : String(r.points)),
        );
        t.append(tr);
      }
      // A team name that won't fit beside its driver is left out, not cut off.
      const fitTeams = () => {
        for (const td of t.querySelectorAll<HTMLElement>('td.name')) {
          const team = td.querySelector<HTMLElement>('.team');
          if (!team) continue;
          team.hidden = false;
          team.hidden = td.scrollWidth > td.clientWidth + 1;
        }
      };
      draws.push(fitTeams);
      if (typeof ResizeObserver !== 'undefined') {
        // The table, and each name and team: they widen when their face loads.
        const ro = new ResizeObserver(fitTeams);
        ro.observe(t);
        for (const e of t.querySelectorAll('td.name > *')) ro.observe(e);
        observers.push(ro);
      }
      const sb = button(
        'box-btn',
        [box('standings', v.table.title, h('span', 'box-col px', stars ? 'Stars' : 'Pts'), t)],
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
      const st = v.fans.streak;
      side.append(
        box(
          'fans',
          `Fans ${v.fans.pct}%`,
          // A hot streak or wreck run on the box's top edge, like the standings' Pts.
          st ? h('span', `box-col fan-streak px${st.hot ? ' hot' : ''}`, st.text) : null,
          bar,
          h('span', 'fan-count px', v.fans.count),
        ),
      );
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
      // The name across the top, then the car beside this race's goal.
      h('span', 'sponsor-title', logoBadge(sp, 24, { round: true }), h('b', 'px', sp.name)),
      h('div', 'sponsor-row', car.frame, v.deal ? goalLine(v.deal.line) : null),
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
            faceArt(v.face ?? 0, PLAYER.sponsor, 42, 'face-art home-face'),
            h(
              'span',
              'driver-id',
              h('span', 'plate px', `#${carNumber(PLAYER.number)}`),
              starRow(v.stars ?? 0),
            ),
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
    const set = button('btn icon', [wrenchIcon()], actions.settings);
    set.setAttribute('aria-label', 'Settings');
    bar.append(set);
    // The menu buttons share the row out, so no gap opens beside Settings.
    if (!v.buttons.length) bar.append(h('span', 'grow'));
    for (const b of v.buttons) {
      const el = button('btn px fill', [b.label], () => actions.open(b.id));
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
