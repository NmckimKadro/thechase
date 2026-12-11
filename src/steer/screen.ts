/**
 * The steering race screen: the canvas, HUD, thumb controls, pause card and
 * the loop that runs one race. The game mounts it over its own screens and
 * the /steer/ test page uses it on its own. The host decides what a race is
 * (track, field, laps) and what happens when it ends.
 */
import './steer.css';
import type { Track } from '../sim/track';
import {
  alongside,
  createSteerRace,
  gap,
  currentLap,
  drainSteerEvents,
  DT,
  lapTimes,
  position,
  stepSteer,
  toMph,
  type Assist,
  type Level,
  type SCar,
  type SteerCar,
  type SteerEntry,
  type SteerEvent,
  type SteerRace,
} from './model';
import { createSteerView, type CarLook } from './view';
import type { Audio } from '../audio/audio';
import { packLevel } from '../audio/cues';
import { createSqueal } from './squeal';

export type SteerMode = 'slide' | 'buttons' | 'tilt';
export type GasMode = 'auto' | 'pedal';

/** How you drive: kept on the device, shared by every steering race. */
export interface DriveOptions {
  steer: SteerMode;
  assist: Assist;
  gas: GasMode;
  setup: number;
  flipTilt: boolean;
}

const KEY = 'thechase.steer.v1';
const DEFAULTS: DriveOptions = {
  steer: 'slide',
  assist: 'full',
  gas: 'auto',
  setup: 0,
  flipTilt: false,
};
const STEERS: SteerMode[] = ['slide', 'buttons', 'tilt'];
const ASSISTS: Assist[] = ['full', 'half', 'off'];

function loadDrive(): DriveOptions {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<DriveOptions>;
    return {
      steer: STEERS.includes(raw.steer as SteerMode) ? (raw.steer as SteerMode) : DEFAULTS.steer,
      assist: ASSISTS.includes(raw.assist as Assist) ? (raw.assist as Assist) : DEFAULTS.assist,
      gas: raw.gas === 'pedal' ? 'pedal' : 'auto',
      setup: typeof raw.setup === 'number' ? Math.max(-2, Math.min(2, raw.setup)) : 0,
      flipTilt: raw.flipTilt === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/** One race for the screen to run. */
export interface SteerRun {
  track: Track;
  seed: number;
  laps: number;
  field: number;
  playerSlot: number;
  level: Level;
  /** Spins bring out the yellow (Pro and Legend). */
  cautions?: boolean;
  entries?: SteerEntry[];
  playerNum?: string;
  power?: number;
  car?: SteerCar;
  /** Drive your car with the AI (`?bot`, for checks without hands). */
  bot?: boolean;
}

/** What you did in the race, for the results, ratings, fans and rivals. */
export interface SteerStats {
  /** Spots gained under green (lost spots don't take them away). */
  passes: number;
  lapsLed: number;
  /** The leader's car number each time you crossed the line. */
  leaders: string[];
  contacts: number;
  /** The number of each car you touched, once per contact. */
  hits: string[];
  /** Cars that spun right after you hit them. */
  wrecked: string[];
  draftSeconds: number;
  bestLap: number;
  lastLap: number;
  /** The fastest lap by any other car, or 0. */
  fieldBest: number;
  /** Times you spun and hit the wall. */
  spins: number;
  walls: number;
  cautions: number;
}

const newStats = (): SteerStats => ({
  passes: 0,
  lapsLed: 0,
  leaders: [],
  contacts: 0,
  hits: [],
  wrecked: [],
  draftSeconds: 0,
  bestLap: 0,
  lastLap: 0,
  fieldBest: 0,
  spins: 0,
  walls: 0,
  cautions: 0,
});

export interface RunHooks {
  /** The race is over (a moment after you cross the line). */
  done(race: SteerRace, stats: SteerStats): void;
  /** Quit from the pause card. */
  quit(): void;
  /** Restart from the pause card: the race to run again. Without it there's no Restart. */
  restart?: () => SteerRun;
  quitLabel?: string;
}

export interface ScreenOptions {
  audio: Audio;
  /** Paint, number and body for each car. */
  look?: (c: SCar) => CarLook | undefined;
}

export interface SteerScreen {
  /** Show the screen and run a race. */
  run(cfg: SteerRun, hooks: RunHooks): void;
  /** Show a card over the (paused) race; returns it for wiring buttons. */
  card(html: string): HTMLElement;
  /** The driving options as segmented buttons, for a card. Wire with `wireOptions`. */
  optionsHtml(): string;
  wireOptions(card: HTMLElement): void;
  /** Hide the screen and stop the race. */
  close(): void;
  readonly open: boolean;
  readonly race: SteerRace | null;
}

const SETUPS: [number, string][] = [
  [-2, 'Tight'],
  [-1, 'Bit tight'],
  [0, 'Balanced'],
  [1, 'Bit loose'],
  [2, 'Loose'],
];

const MARKUP = `
  <canvas class="st-view" aria-label="Chase camera view of the race"></canvas>
  <section class="st-top">
    <p class="st-pos"><b data-st="pos">P1</b><span data-st="of">/1</span></p>
    <p class="st-lap">Lap <b data-st="lap">1/1</b></p>
    <p class="st-times">Last <b data-st="last">--.--</b> Best <b data-st="best">--.--</b></p>
    <ol class="st-board" data-st="board" aria-label="Running order"></ol>
  </section>
  <button class="st-pause" data-st="pause" aria-label="Pause"><i></i><i></i></button>
  <p class="st-say" data-st="say" aria-live="polite"></p>
  <section class="st-dash" aria-hidden="true">
    <p class="st-mph"><b data-st="mph">0</b> mph</p>
    <div class="st-meters">
      <span>Draft</span>
      <div class="st-meter"><i data-st="draft"></i></div>
      <span>Car</span>
      <div class="st-meter dmg"><i data-st="dmg"></i></div>
    </div>
  </section>
  <div class="st-steer" data-st="zone" aria-label="Steering: slide your thumb left or right">
    <div class="st-knob-track" data-st="bar">
      <span class="st-end low">Low</span><span class="st-end high">Wall</span>
      <i class="st-knob" data-st="knob"></i>
    </div>
    <small data-st="hint">Slide to steer</small>
  </div>
  <div class="st-steer-btns" data-st="btns" hidden>
    <button class="st-pad" data-st="left" aria-label="Steer left">&lsaquo;</button>
    <button class="st-pad" data-st="right" aria-label="Steer right">&rsaquo;</button>
  </div>
  <div class="st-pedals">
    <button class="st-pad brake" data-st="brake">Brake</button>
    <button class="st-pad gas" data-st="gas">Gas</button>
  </div>
  <div class="st-overlay" data-st="overlay" hidden>
    <div class="st-card" data-st="card"></div>
  </div>
  <div class="st-rotate"><p>Turn your phone sideways</p></div>`;

export function createSteerScreen(host: HTMLElement, options: ScreenOptions): SteerScreen {
  const root = document.createElement('section');
  root.className = 'st';
  root.hidden = true;
  root.innerHTML = MARKUP;
  host.append(root);
  const $ = <T extends HTMLElement>(name: string) => {
    const el = root.querySelector<T>(`[data-st="${name}"]`);
    if (!el) throw new Error(`steer screen: ${name} missing`);
    return el;
  };
  const canvas = root.querySelector<HTMLCanvasElement>('.st-view');
  if (!canvas) throw new Error('steer screen: canvas missing');
  const view = createSteerView(canvas, options.look);
  const audio = options.audio;
  const squeal = createSqueal();
  const unlock = () => {
    audio.unlock();
    squeal.unlock();
  };
  root.addEventListener('pointerdown', unlock);

  let opts = loadDrive();
  const save = () => localStorage.setItem(KEY, JSON.stringify(opts));

  let race: SteerRace | null = null;
  let run: SteerRun | null = null;
  let hooks: RunHooks | null = null;
  let paused = true;
  let open = false;
  const prev = { s: new Float64Array(64), lat: new Float64Array(64) };

  // ---- Input ----
  const input = { steer: 0, gas: false, brake: false, left: false, right: false, tilt: 0 };
  let slideId: number | null = null;
  const zone = $('zone');
  const bar = $('bar');
  const knob = $('knob');
  const KNOB = 26;
  /** Where the thumb is along the bar: 1 at the left end (down the track), -1 at the right. */
  const barValue = (x: number) => {
    const r = bar.getBoundingClientRect();
    const half = r.width / 2 - KNOB;
    return Math.max(-1, Math.min(1, (r.left + r.width / 2 - x) / half));
  };
  zone.addEventListener('pointerdown', (e) => {
    if (opts.steer !== 'slide') return;
    slideId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    // The hint has done its job once the thumb is down.
    $('hint').hidden = true;
    input.steer = barValue(e.clientX);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === slideId) input.steer = barValue(e.clientX);
  });
  const endSlide = (e: PointerEvent) => {
    if (e.pointerId !== slideId) return;
    slideId = null;
    // As a steering wheel it springs back to center; as "where to drive" it stays put.
    if (opts.assist !== 'full') input.steer = 0;
  };
  zone.addEventListener('pointerup', endSlide);
  zone.addEventListener('pointercancel', endSlide);

  const hold = (name: string, on: (v: boolean) => void) => {
    const el = $(name);
    const set = (v: boolean) => {
      on(v);
      el.classList.toggle('on', v);
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      set(true);
    });
    el.addEventListener('pointerup', () => set(false));
    el.addEventListener('pointercancel', () => set(false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  hold('left', (v) => (input.left = v));
  hold('right', (v) => (input.right = v));
  hold('gas', (v) => (input.gas = v));
  hold('brake', (v) => (input.brake = v));

  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => {
    if (!open) return;
    keys.add(e.key);
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') togglePause();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key));
  /** Nothing held: a new race, or the window lost focus with a key down. */
  const letGo = () => {
    keys.clear();
    slideId = null;
    input.gas = input.brake = input.left = input.right = false;
    for (const el of root.querySelectorAll('.st-pad.on')) el.classList.remove('on');
  };
  window.addEventListener('blur', letGo);

  // Tilt: the phone's roll in landscape, read from gravity.
  let tiltOn = false;
  const onMotion = (e: DeviceMotionEvent) => {
    const g = e.accelerationIncludingGravity;
    if (!g || g.y == null) return;
    const angle = screen.orientation?.angle ?? 90;
    const side = angle === 270 || angle === -90 ? -1 : 1;
    const flip = opts.flipTilt ? -1 : 1;
    // About 25 degrees of roll is full steering.
    input.tilt = Math.max(-1, Math.min(1, (g.y * side * flip) / 4.2));
  };
  async function enableTilt() {
    if (tiltOn) return;
    const D = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof D.requestPermission === 'function') {
      try {
        if ((await D.requestPermission()) !== 'granted') return;
      } catch {
        return;
      }
    }
    tiltOn = true;
    window.addEventListener('devicemotion', onMotion);
  }

  let rampSteer = 0;
  let brakeRamp = 0;
  /** "Car steers itself": the thumb picks where across the track to drive, -1 (bottom) to 1 (wall). */
  let aimAt = 0;
  function readInputs(r: SteerRace) {
    if (run?.bot) {
      r.player.ai ??= {
        turnLine: -0.4,
        straightLine: 0.3,
        margin: 0.99,
        target: r.player.lat,
        passTime: 0,
        passSide: 1,
      };
      return;
    }
    const aimMode = opts.assist === 'full';
    const kl = keys.has('ArrowLeft') || keys.has('a');
    const kr = keys.has('ArrowRight') || keys.has('d');
    const held = (input.left || kl ? 1 : 0) - (input.right || kr ? 1 : 0);
    let steer = 0;
    if (aimMode) {
      // Slide and tilt set the spot directly; buttons and keys move it across.
      if (opts.steer === 'slide') aimAt = -input.steer;
      else if (opts.steer === 'tilt') aimAt = -input.tilt;
      if (held) aimAt = Math.max(-1, Math.min(1, aimAt - held * DT * 1.4));
    } else {
      if (opts.steer === 'slide') steer = Math.sign(input.steer) * Math.abs(input.steer) ** 1.4;
      if (opts.steer === 'tilt') steer = input.tilt;
      if (opts.steer === 'buttons' || held) {
        rampSteer += Math.max(-DT * 7, Math.min(DT * 7, held - rampSteer));
        steer = rampSteer;
      }
    }
    const brakeHeld = input.brake || keys.has('ArrowDown') || keys.has('s') || keys.has(' ');
    // The brake builds up while held: a tap is a lift and a touch, a hold is full brakes.
    brakeRamp = brakeHeld ? Math.min(1, brakeRamp + DT * 2.2) : 0;
    const brake = brakeHeld ? 0.25 + 0.75 * brakeRamp : 0;
    const gasKey = keys.has('ArrowUp') || keys.has('w');
    const gas = opts.gas === 'auto' ? !brake : input.gas || gasKey;
    r.player.input = {
      steer,
      gas: gas ? 1 : 0,
      brake,
      ...(aimMode ? { aim: aimAt * (r.edge - 4) } : {}),
    };
    const shown = aimMode ? -aimAt : steer;
    const half = bar.clientWidth / 2 - KNOB;
    knob.style.transform = `translateX(${-shown * half}px)`;
  }

  // ---- HUD ----
  const hud = {
    pos: $('pos'),
    of: $('of'),
    lap: $('lap'),
    last: $('last'),
    best: $('best'),
    mph: $('mph'),
    draft: $('draft'),
    dmg: $('dmg'),
    say: $('say'),
    board: $('board'),
  };
  const shownNum = (c: SCar) => options.look?.(c)?.num ?? c.num;
  let boardKey = '';
  /** The leader, the cars just ahead and behind you, and you, with time gaps. */
  function updateBoard(r: SteerRace) {
    const p = r.player;
    const me = position(r, p);
    const show = new Set([1, me - 1, me, me + 1].filter((n) => n >= 1 && n <= r.cars.length));
    const speed = Math.max(p.v, 20);
    const rows = [...show].map((n) => {
      const c = r.order[n - 1];
      if (!c) return '';
      const laps = Math.round((c.s - p.s - gap(r, p, c)) / r.world.length);
      const t = gap(r, p, c) / speed;
      const behind =
        laps !== 0
          ? `${laps > 0 ? '−' : '+'}${Math.abs(laps)} lap`
          : `${t > 0 ? '−' : '+'}${Math.abs(t).toFixed(1)}`;
      return `<li class="${c.isPlayer ? 'you' : ''}"><b>P${n}</b>#${shownNum(c)}<span>${c.isPlayer ? 'You' : behind}</span></li>`;
    });
    const html = rows.join('');
    if (html !== boardKey) {
      boardKey = html;
      hud.board.innerHTML = html;
    }
  }
  const spotWas = { low: false, high: false };
  /** The spotter: "Car low" or "Car high" as one comes alongside, "Clear" when it's gone. */
  function spotter(r: SteerRace) {
    if (r.phase !== 'race') return;
    const now = alongside(r, r.player);
    let call = '';
    if (now.low && !spotWas.low) call = 'Car low';
    else if (now.high && !spotWas.high) call = 'Car high';
    else if ((spotWas.low || spotWas.high) && !now.low && !now.high) call = 'Clear';
    if (call) {
      say(call, 0.8);
      audio.say(call);
    }
    spotWas.low = now.low;
    spotWas.high = now.high;
  }
  let sayUntil = 0;
  function say(text: string, seconds = 1.4) {
    hud.say.textContent = text;
    sayUntil = performance.now() + seconds * 1000;
  }
  function updateHud(r: SteerRace, now: number) {
    const p = r.player;
    hud.pos.textContent = `P${position(r, p)}`;
    hud.of.textContent = `/${r.cars.length}`;
    hud.lap.textContent = `${Math.min(r.laps, currentLap(r, p))}/${r.laps}`;
    const laps = lapTimes(r, p);
    const lastLap = laps[laps.length - 1];
    hud.last.textContent = lastLap ? lastLap.toFixed(2) : '--.--';
    hud.best.textContent = laps.length ? Math.min(...laps).toFixed(2) : '--.--';
    hud.mph.textContent = String(Math.round(toMph(p.v)));
    hud.draft.style.width = `${Math.round(p.draft * 100)}%`;
    hud.dmg.style.width = `${Math.round(100 - p.damage)}%`;
    if (r.tick % 15 === 0) updateBoard(r);
    spotter(r);
    if (r.phase === 'countdown') {
      hud.say.textContent = String(Math.max(1, Math.ceil(3 - r.count)));
    } else if (now > sayUntil) hud.say.textContent = '';
  }

  let stats = newStats();
  let posWas = 0;
  /** Cars you touched, by id, and the tick: a spin soon after is your doing. */
  const touched = new Map<number, number>();
  function track(r: SteerRace) {
    // Under the yellow nothing counts, and the restart order isn't a pass.
    if (r.phase !== 'race' || r.yellow > 0) {
      posWas = 0;
      return;
    }
    const p = r.player;
    const pos = position(r, p);
    if (posWas && pos < posWas && p.spin === 0) stats.passes += posWas - pos;
    posWas = pos;
    if (p.draft > 0.3) stats.draftSeconds += DT;
  }
  function trackEvent(r: SteerRace, e: SteerEvent) {
    const p = r.player;
    if (e.kind === 'caution') stats.cautions++;
    if (e.kind === 'spin' && e.car !== p.id) {
      const at = touched.get(e.car);
      const c = r.cars[e.car];
      if (c && at !== undefined && r.tick - at < 90 && !stats.wrecked.includes(c.num))
        stats.wrecked.push(c.num);
    }
    if (e.car !== p.id) return;
    if (e.kind === 'contact' && e.other !== undefined) {
      const o = r.cars[e.other];
      // One contact per car per second: a long rub is one touch, not sixty.
      if (o && r.tick - (touched.get(o.id) ?? -1e9) > 60) {
        stats.contacts++;
        stats.hits.push(o.num);
      }
      if (o) touched.set(o.id, r.tick);
    }
    if (e.kind === 'spin') stats.spins++;
    if (e.kind === 'wall') stats.walls++;
    if (e.kind === 'lap' || e.kind === 'finished') {
      const leader = r.order[0];
      if (leader) stats.leaders.push(leader.num);
      if (leader === p) stats.lapsLed++;
      const laps = lapTimes(r, p);
      stats.lastLap = laps[laps.length - 1] ?? 0;
      stats.bestLap = laps.length ? Math.min(...laps) : 0;
      const field = r.cars.filter((c) => c !== p).flatMap((c) => lapTimes(r, c));
      stats.fieldBest = field.length ? Math.min(...field) : 0;
    }
  }

  const lastSaid = new Map<string, number>();
  let doneTimer = 0;
  function onEvent(r: SteerRace, e: SteerEvent) {
    trackEvent(r, e);
    if (e.car !== r.player.id) return;
    // Handling calls at most every 2.5 s each, so they don't chatter.
    if (e.kind === 'loose' || e.kind === 'push' || e.kind === 'wall') {
      const t = performance.now();
      if (t - (lastSaid.get(e.kind) ?? -1e9) < 2500) return;
      lastSaid.set(e.kind, t);
    }
    if (e.kind === 'caution') {
      say('Caution', 2.4);
      audio.event({ type: 'caution', carId: e.car });
    }
    if (e.kind === 'green') {
      say('Green!');
      audio.event({ type: 'green', restart: (e.value ?? 0) > 0 });
    }
    if (e.kind === 'wall') audio.event({ type: 'wall' });
    if (e.kind === 'spin') audio.event({ type: 'spin', carId: e.car });
    if (e.kind === 'contact')
      audio.event({ type: 'contact', otherId: 0, kind: (e.value ?? 0) > 10 ? 'dump' : 'rub' });
    if (e.kind === 'loose') say('Loose!', 0.8);
    if (e.kind === 'push') say('Tight!', 0.8);
    if (e.kind === 'spin') say('Spun out', 1.6);
    if (e.kind === 'wall') say('Wall!', 0.8);
    if (e.kind === 'lap' && (e.value ?? 0) <= r.laps) say(`Lap ${e.value ?? ''}`, 1);
    if (e.kind === 'finished') {
      say(`Finished P${position(r, r.player)}`, 3);
      window.clearTimeout(doneTimer);
      doneTimer = window.setTimeout(() => {
        if (race !== r || !open) return;
        paused = true;
        hooks?.done(r, stats);
      }, 1400);
    }
  }

  // ---- Cards ----
  const overlay = $('overlay');
  const cardEl = $('card');
  function card(html: string): HTMLElement {
    paused = true;
    cardEl.innerHTML = html;
    overlay.hidden = false;
    return cardEl;
  }
  const seg = <T extends string | number>(
    name: keyof DriveOptions,
    choices: [T, string][],
  ): string =>
    `<div class="st-seg" data-opt="${name}">${choices
      .map(
        ([v, label]) =>
          `<button data-v="${v}" aria-pressed="${opts[name] === v}">${label}</button>`,
      )
      .join('')}</div>`;
  function optionsHtml(): string {
    return `
      <div class="st-opts">
        <div class="st-line">
          <label>Steer by</label>${seg<SteerMode>('steer', [
            ['slide', 'Thumb slide'],
            ['buttons', 'Buttons'],
            ['tilt', 'Tilt'],
          ])}
          <label>Car steers</label>${seg<Assist>('assist', [
            ['full', 'Itself'],
            ['half', 'Half'],
            ['off', 'Off'],
          ])}
        </div>
        <div class="st-line">
          <label>Setup</label>${seg('setup', SETUPS)}
          <label>Gas</label>${seg<GasMode>('gas', [
            ['auto', 'Auto'],
            ['pedal', 'Pedal'],
          ])}
        </div>
      </div>`;
  }
  function applyControls() {
    zone.hidden = opts.steer !== 'slide';
    $('btns').hidden = opts.steer !== 'buttons';
    $('gas').hidden = opts.gas === 'auto';
    $('hint').textContent =
      opts.assist === 'full' ? 'Put your thumb where you want to drive' : 'Slide to steer';
  }
  function wireOptions(el: HTMLElement) {
    el.querySelectorAll<HTMLElement>('.st-seg[data-opt]').forEach((group) => {
      group.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        const name = group.dataset.opt as keyof DriveOptions;
        const raw = b.dataset.v ?? '';
        const value = typeof opts[name] === 'number' ? Number(raw) : raw;
        opts = { ...opts, [name]: value } as DriveOptions;
        save();
        group
          .querySelectorAll('button')
          .forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        applyControls();
        if (name === 'steer' && opts.steer === 'tilt') void enableTilt();
        if (name === 'assist') input.steer = opts.assist === 'full' ? -aimAt : 0;
        if (race) {
          race.assist = opts.assist;
          race.setup = opts.setup;
        }
      });
    });
  }

  function showPause() {
    if (!race || !hooks) return;
    const el = card(`
      <h2>Paused</h2>
      ${optionsHtml()}
      <div class="st-row">
        <span class="grow">Car steers Itself: your thumb picks where on the track to drive. Half and Off: your thumb is the steering wheel.</span>
        <button class="st-ghost" data-act="quit">${hooks.quitLabel ?? 'Quit'}</button>
        ${hooks.restart ? '<button class="st-ghost" data-act="restart">Restart</button>' : ''}
        <button class="st-go" data-act="resume">Resume</button>
      </div>`);
    wireOptions(el);
    el.querySelector('[data-act="resume"]')?.addEventListener('click', resume);
    el.querySelector('[data-act="restart"]')?.addEventListener('click', () => {
      if (hooks?.restart) begin(hooks.restart(), hooks);
    });
    el.querySelector('[data-act="quit"]')?.addEventListener('click', () => hooks?.quit());
  }
  function resume() {
    overlay.hidden = true;
    paused = false;
    last = performance.now();
  }
  function togglePause() {
    if (!race || !open) return;
    if (paused) {
      if (race.phase !== 'done' && cardEl.querySelector('[data-act="resume"]')) resume();
    } else showPause();
  }
  $('pause').addEventListener('click', togglePause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && open && race && !paused && race.phase !== 'done') showPause();
  });

  function begin(cfg: SteerRun, h: RunHooks) {
    run = cfg;
    hooks = h;
    letGo();
    if (opts.steer === 'tilt') void enableTilt();
    const r = createSteerRace({
      track: cfg.track,
      seed: cfg.seed,
      field: cfg.field,
      laps: cfg.laps,
      playerSlot: cfg.playerSlot,
      setup: opts.setup,
      assist: opts.assist,
      level: cfg.level,
      cautions: cfg.cautions ?? false,
      ...(cfg.entries ? { entries: cfg.entries } : {}),
      ...(cfg.playerNum ? { playerNum: cfg.playerNum } : {}),
      ...(cfg.power ? { power: cfg.power } : {}),
      ...(cfg.car ? { car: cfg.car } : {}),
    });
    race = r;
    stats = newStats();
    posWas = 0;
    touched.clear();
    boardKey = '';
    spotWas.low = spotWas.high = false;
    if (prev.s.length < r.cars.length) {
      prev.s = new Float64Array(r.cars.length);
      prev.lat = new Float64Array(r.cars.length);
    }
    for (const c of r.cars) {
      prev.s[c.id] = c.s;
      prev.lat[c.id] = c.lat;
    }
    aimAt = r.player.lat / (r.edge - 4);
    input.steer = opts.assist === 'full' ? -aimAt : 0;
    $('hint').hidden = false;
    applyControls();
    root.hidden = false;
    if (!open) {
      open = true;
      requestAnimationFrame(frame);
    }
    acc = 0;
    resume();
  }

  function close() {
    open = false;
    paused = true;
    race = null;
    letGo();
    root.hidden = true;
    window.clearTimeout(doneTimer);
    audio.idle();
    squeal.set(0, 0);
  }

  // ---- Loop ----
  let last = performance.now();
  let acc = 0;
  let countdownWas = 0;
  function frame(now: number) {
    if (!open) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const r = race;
    if (r) {
      if (!paused) {
        acc += dt;
        let n = 0;
        while (acc >= DT && n < 5) {
          for (const c of r.cars) {
            prev.s[c.id] = c.s;
            prev.lat[c.id] = c.lat;
          }
          readInputs(r);
          stepSteer(r);
          track(r);
          for (const e of drainSteerEvents(r)) onEvent(r, e);
          acc -= DT;
          n++;
        }
        if (n === 5) acc = 0;
      }
      view.draw(r, prev, paused ? 1 : acc / DT, dt);
      if (paused || r.phase === 'done') {
        audio.idle();
        squeal.set(0, 0);
      } else {
        const p = r.player;
        squeal.set(p.frontSlide, p.spin > 0 ? 1.5 : p.rearSlide);
        const near = r.cars.filter((c) => c !== p).map((c) => Math.abs(gap(r, p, c)));
        audio.engine(p.v / r.feel.top, p.input.gas > 0, packLevel(near));
      }
      if (r.phase === 'countdown') {
        const n = Math.ceil(3 - r.count);
        if (n !== countdownWas) audio.event({ type: 'countdown', n });
        countdownWas = n;
      }
      updateHud(r, now);
    }
    requestAnimationFrame(frame);
  }

  return {
    run: begin,
    card,
    optionsHtml,
    wireOptions,
    close,
    get open() {
      return open;
    },
    get race() {
      return race;
    },
  };
}
