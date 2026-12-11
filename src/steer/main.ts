/**
 * The free steering test page (/steer/). One race at a time on one of four
 * tracks, with the options to try: how you steer, how much the car steers
 * itself, auto gas or a Gas pedal, and the setup from tight to loose.
 */
import '@fontsource/jersey-10/latin-400.css';
import './steer.css';
import { applyTokens } from '../ui/tokens';
import { trackById } from '../data/tracks';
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
  type SteerEvent,
  type SteerRace,
} from './model';
import { createSteerView } from './view';
import { createAudio } from '../audio/audio';
import { packLevel } from '../audio/cues';
import { createSqueal } from './squeal';

applyTokens();

// Sound: the game's synthesized engine, pack, wind and crowd, and its spotter voice.
const audio = createAudio();
const squeal = createSqueal();
const unlockSound = () => {
  audio.unlock();
  squeal.unlock();
};
window.addEventListener('pointerdown', unlockSound);
window.addEventListener('keydown', unlockSound);

type SteerMode = 'slide' | 'buttons' | 'tilt';
type GasMode = 'auto' | 'pedal';

interface Options {
  track: string;
  steer: SteerMode;
  assist: Assist;
  gas: GasMode;
  setup: number;
  laps: number;
  field: number;
  level: Level;
  flipTilt: boolean;
}

const KEY = 'thechase.steertest.v1';
const DEFAULTS: Options = {
  track: 'lone-pine',
  steer: 'slide',
  assist: 'full',
  gas: 'auto',
  setup: 0,
  laps: 5,
  field: 12,
  level: 'pro',
  flipTilt: false,
};

function load(): Options {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Options>;
    return { ...DEFAULTS, ...raw };
  } catch {
    return { ...DEFAULTS };
  }
}
let opts = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(opts));

const TRACK_CHOICES: [string, string][] = [
  ['lone-pine', 'Sunflower 1.5 mi'],
  ['cedar-hollow', 'State Line short'],
  ['blue-ridge', 'Blue Ridge tight'],
  ['bayshore', 'Sand Coast super'],
];
const SETUPS: [number, string][] = [
  [-2, 'Tight'],
  [-1, 'Bit tight'],
  [0, 'Balanced'],
  [1, 'Bit loose'],
  [2, 'Loose'],
];

const $ = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};

const canvas = $<HTMLCanvasElement>('view');
const view = createSteerView(canvas);
const overlay = $('overlay');
const menu = $('menu');

let race: SteerRace | null = null;
let paused = true;
const prev = { s: new Float64Array(64), lat: new Float64Array(64) };

// ---- Input ----
const input = { steer: 0, gas: false, brake: false, left: false, right: false, tilt: 0 };
let slideId: number | null = null;
const zone = $('steer-zone');
const bar = $('knob-track');
const knob = $('knob');
const KNOB = 26;

/** Where the thumb is along the bar: 1 at the left end (down the track), -1 at the right. */
function barValue(x: number): number {
  const r = bar.getBoundingClientRect();
  const half = r.width / 2 - KNOB;
  return Math.max(-1, Math.min(1, (r.left + r.width / 2 - x) / half));
}
zone.addEventListener('pointerdown', (e) => {
  if (opts.steer !== 'slide') return;
  slideId = e.pointerId;
  zone.setPointerCapture(e.pointerId);
  // The hint has done its job once the thumb is down.
  $('steer-hint').hidden = true;
  // The knob jumps to the thumb: wherever you touch is where it is.
  input.steer = barValue(e.clientX);
});
zone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== slideId) return;
  input.steer = barValue(e.clientX);
});
const endSlide = (e: PointerEvent) => {
  if (e.pointerId !== slideId) return;
  slideId = null;
  // As a steering wheel it springs back to center; as "where to drive" it stays put.
  if (opts.assist !== 'full') input.steer = 0;
};
zone.addEventListener('pointerup', endSlide);
zone.addEventListener('pointercancel', endSlide);

function hold(id: string, on: (v: boolean) => void) {
  const el = $(id);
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
}
hold('btn-left', (v) => (input.left = v));
hold('btn-right', (v) => (input.right = v));
hold('btn-gas', (v) => (input.gas = v));
hold('btn-brake', (v) => (input.brake = v));

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.key);
  if (e.key === 'Escape' || e.key === 'p') togglePause();
});
window.addEventListener('keyup', (e) => keys.delete(e.key));

// Tilt: the phone's roll in landscape, read from gravity.
function onMotion(e: DeviceMotionEvent) {
  const g = e.accelerationIncludingGravity;
  if (!g || g.y == null) return;
  const angle = screen.orientation?.angle ?? 90;
  const side = angle === 270 || angle === -90 ? -1 : 1;
  const flip = opts.flipTilt ? -1 : 1;
  // About 25 degrees of roll is full steering.
  input.tilt = Math.max(-1, Math.min(1, (g.y * side * flip) / 4.2));
}
async function enableTilt() {
  const D = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
  if (typeof D.requestPermission === 'function') {
    try {
      if ((await D.requestPermission()) !== 'granted') return;
    } catch {
      return;
    }
  }
  window.addEventListener('devicemotion', onMotion);
}

let rampSteer = 0;
let brakeRamp = 0;
/** "Car steers itself": the thumb picks where across the track to drive, -1 (bottom) to 1 (wall). */
let aimAt = 0;
/** `?bot` drives your car with the AI, for checking the page without hands. */
const BOT = new URLSearchParams(location.search).has('bot');
function readInputs(r: SteerRace) {
  if (BOT) {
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
    return `<li class="${c.isPlayer ? 'you' : ''}"><b>P${n}</b>#${c.num}<span>${c.isPlayer ? 'You' : behind}</span></li>`;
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
  hud.lap.textContent = `${currentLap(r, p)}/${r.laps}`;
  const laps = lapTimes(r, p);
  const last = laps[laps.length - 1];
  hud.last.textContent = last ? last.toFixed(2) : '--.--';
  hud.best.textContent = laps.length ? Math.min(...laps).toFixed(2) : '--.--';
  hud.mph.textContent = String(Math.round(toMph(p.v)));
  hud.draft.style.width = `${Math.round(p.draft * 100)}%`;
  hud.dmg.style.width = `${Math.round(100 - p.damage)}%`;
  if (r.tick % 15 === 0) updateBoard(r);
  spotter(r);
  if (r.phase === 'countdown') {
    hud.say.textContent = String(Math.max(1, Math.ceil(3 - r.clock)));
  } else if (now > sayUntil) hud.say.textContent = '';
}

const lastSaid = new Map<string, number>();
function onEvent(r: SteerRace, e: SteerEvent) {
  if (e.car !== r.player.id) return;
  // Handling calls at most every 2.5 s each, so they don't chatter.
  if (e.kind === 'loose' || e.kind === 'push' || e.kind === 'wall') {
    const t = performance.now();
    if (t - (lastSaid.get(e.kind) ?? -1e9) < 2500) return;
    lastSaid.set(e.kind, t);
  }
  if (e.kind === 'green') {
    say('Green!');
    audio.event({ type: 'green' });
  }
  if (e.kind === 'wall') audio.event({ type: 'wall' });
  if (e.kind === 'spin') audio.event({ type: 'spin', carId: e.car });
  if (e.kind === 'contact')
    audio.event({ type: 'contact', otherId: 0, kind: (e.value ?? 0) > 10 ? 'dump' : 'rub' });
  if (e.kind === 'loose') say('Loose!', 0.8);
  if (e.kind === 'push') say('Tight!', 0.8);
  if (e.kind === 'spin') say('Spun out', 1.6);
  if (e.kind === 'wall') say('Wall!', 0.8);
  if (e.kind === 'lap') say(`Lap ${e.value ?? ''}`, 1);
  if (e.kind === 'finished') {
    setTimeout(showResults, 1200);
    say(`Finished P${position(r, r.player)}`, 3);
  }
}

// ---- Menus ----
function seg<T extends string | number>(name: keyof Options, choices: [T, string][]): string {
  return `<div class="st-seg" data-opt="${name}">${choices
    .map(
      ([v, label]) => `<button data-v="${v}" aria-pressed="${opts[name] === v}">${label}</button>`,
    )
    .join('')}</div>`;
}

function showMenu(mode: 'start' | 'pause') {
  paused = true;
  overlay.hidden = false;
  menu.innerHTML = `
    <h2>${mode === 'pause' ? 'Paused' : 'Steering test'}</h2>
    <p>No lanes. Too fast for your line and the front washes up the track (tight); brake hard mid-turn or get hit on a rear corner and the back steps out (loose). Steer against a slide to catch it, and listen for the tires.</p>
    <div class="st-opts">
      <div class="st-line"><label>Track</label>${seg('track', TRACK_CHOICES)}</div>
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
      <div class="st-line"><label>Setup</label>${seg('setup', SETUPS)}
        <label>Field</label>${seg<Level>('level', [
          ['rookie', 'Rookie'],
          ['pro', 'Pro'],
          ['legend', 'Legend'],
        ])}
      </div>
      <div class="st-line">
        <label>Gas</label>${seg<GasMode>('gas', [
          ['auto', 'Auto'],
          ['pedal', 'Pedal'],
        ])}
        <label>Laps</label>${seg('laps', [
          [3, '3'],
          [5, '5'],
          [10, '10'],
        ])}
        <label>Cars</label>${seg('field', [
          [8, '8'],
          [12, '12'],
          [20, '20'],
        ])}
      </div>
    </div>
    <div class="st-row">
      <span class="grow">Car steers Itself: your thumb picks where on the track to drive. Half and Off: your thumb is the steering wheel.</span>
      ${seg<string>('flipTilt' as keyof Options, [['true', 'Flip tilt']])}
      ${mode === 'pause' ? '<button class="st-ghost" id="btn-resume">Resume</button>' : ''}
      <button class="st-go" id="btn-start">${mode === 'pause' ? 'Restart' : 'Race'}</button>
    </div>`;
  // Booleans are stored as booleans; the buttons carry strings.
  const flip = menu.querySelector<HTMLElement>('[data-opt="flipTilt"]');
  if (flip) flip.hidden = opts.steer !== 'tilt';
  flip?.querySelector('button')?.setAttribute('aria-pressed', String(opts.flipTilt));
  menu.querySelectorAll<HTMLElement>('.st-seg').forEach((group) => {
    group.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const name = group.dataset.opt as keyof Options;
      const raw = b.dataset.v ?? '';
      const cur = opts[name];
      const value = typeof cur === 'number' ? Number(raw) : typeof cur === 'boolean' ? !cur : raw;
      opts = { ...opts, [name]: value } as Options;
      save();
      group
        .querySelectorAll('button')
        .forEach((x) =>
          x.setAttribute('aria-pressed', String(name === 'flipTilt' ? opts.flipTilt : x === b)),
        );
      if (flip) flip.hidden = opts.steer !== 'tilt';
      applyControls();
      if (name === 'assist') input.steer = opts.assist === 'full' ? -aimAt : 0;
      if (race && (name === 'assist' || name === 'setup')) {
        race.assist = opts.assist;
        race.setup = opts.setup;
      }
    });
  });
  menu.querySelector('#btn-start')?.addEventListener('click', () => void start());
  menu.querySelector('#btn-resume')?.addEventListener('click', resume);
}

function showResults() {
  if (!race) return;
  const r = race;
  paused = true;
  overlay.hidden = false;
  const laps = lapTimes(r, r.player);
  const best = laps.length ? Math.min(...laps).toFixed(2) : '--.--';
  const fieldBest = Math.min(...r.cars.flatMap((c) => lapTimes(r, c)));
  menu.innerHTML = `
    <h2>Finished P${position(r, r.player)}</h2>
    <div class="st-results">
      <div>Your best lap<b>${best}</b></div>
      <div>Field's best<b>${Number.isFinite(fieldBest) ? fieldBest.toFixed(2) : '--.--'}</b></div>
      <div>Car<b>${Math.round(100 - r.player.damage)}%</b></div>
    </div>
    <div class="st-row">
      <span class="grow">Tell Claude how the steering felt: too twitchy, too slow, which mode you liked.</span>
      <button class="st-ghost" id="btn-opts">Options</button>
      <button class="st-go" id="btn-again">Race again</button>
    </div>`;
  menu.querySelector('#btn-again')?.addEventListener('click', () => void start());
  menu.querySelector('#btn-opts')?.addEventListener('click', () => showMenu('start'));
}

function applyControls() {
  $('steer-zone').hidden = opts.steer !== 'slide';
  $('steer-btns').hidden = opts.steer !== 'buttons';
  $('btn-gas').hidden = opts.gas === 'auto';
  $('steer-hint').textContent =
    opts.assist === 'full' ? 'Put your thumb where you want to drive' : 'Slide to steer';
}

async function start() {
  if (opts.steer === 'tilt') await enableTilt();
  race = createSteerRace({
    track: trackById(opts.track),
    seed: Math.floor(Math.random() * 1e9),
    field: opts.field,
    laps: opts.laps,
    playerSlot: Math.floor(opts.field * 0.6),
    setup: opts.setup,
    assist: opts.assist,
    level: opts.level,
  });
  boardKey = '';
  spotWas.low = spotWas.high = false;
  if (prev.s.length < race.cars.length) {
    prev.s = new Float64Array(race.cars.length);
    prev.lat = new Float64Array(race.cars.length);
  }
  for (const c of race.cars) {
    prev.s[c.id] = c.s;
    prev.lat[c.id] = c.lat;
  }
  aimAt = race.player.lat / (race.edge - 4);
  input.steer = opts.assist === 'full' ? -aimAt : 0;
  resume();
}

function resume() {
  overlay.hidden = true;
  paused = false;
  last = performance.now();
}

function togglePause() {
  if (!race) return;
  if (paused) {
    if (race.phase !== 'done') resume();
  } else showMenu('pause');
}
$('btn-pause').addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && race && !paused) showMenu('pause');
});

// ---- Loop ----
let last = performance.now();
let acc = 0;
let countdownWas = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (race) {
    const r = race;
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
      squeal.set(r.player.frontSlide, r.player.spin > 0 ? 1.5 : r.player.rearSlide);
      const p = r.player;
      const near = r.cars.filter((c) => c !== p).map((c) => Math.abs(gap(r, p, c)));
      audio.engine(p.v / r.feel.top, p.input.gas > 0, packLevel(near));
    }
    if (r.phase === 'countdown') {
      const n = Math.ceil(3 - r.clock);
      if (n !== countdownWas) audio.event({ type: 'countdown', n });
      countdownWas = n;
    }
    updateHud(r, now);
  }
  requestAnimationFrame(frame);
}

applyControls();
// A race in the background behind the menu, so the page isn't empty.
void start().then(() => showMenu('start'));
requestAnimationFrame(frame);
