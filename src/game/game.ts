/**
 * The race screen: menu → countdown → race → results. Owns the fixed-timestep
 * loop, feeds player input to the sim, and hands sim state to the renderer.
 */
import { CAMERAS, createRenderer, DEFAULT_CAMERA, type CameraName } from '../render/renderer';
import { CAR_STYLES, type CarStyle } from '../render/cars';
import {
  createRace,
  currentLap,
  drainEvents,
  playerCar,
  position,
  setBrake,
  setPush,
  shiftLane,
  spotter,
  step,
  toMph,
  tuning,
  type Difficulty,
  type RaceState,
} from '../sim';
import { fieldFor, PLAYER } from '../data/roster';
import { createBoard } from '../ui/board';
import { calloutFor, finishLine } from '../ui/callouts';
import { color } from '../ui/tokens';
import { advance, createFixedStep } from './loop';

/** The prototype's restart scenario, at a chosen field size, until the race setup screens exist. */
const LAPS = 5;
const FIELD_SIZES = [10, 20, 40] as const;
type FieldSize = (typeof FIELD_SIZES)[number];
const FIELD_WORDS: Record<FieldSize, string> = { 10: 'Ten', 20: 'Twenty', 40: 'Forty' };
/** You start about 60% of the way back, like P7 of 10 in the prototype. */
function startSlot(field: FieldSize): number {
  return Math.round(field * 0.6);
}

/** Camera from ?cam=close|mid|far, for comparing distances on a phone. */
function cameraFromUrl(): CameraName {
  const name = new URLSearchParams(window.location.search).get('cam');
  return name && name in CAMERAS ? (name as CameraName) : DEFAULT_CAMERA;
}

/** Car look from ?cars=modern|pixel|toy|classic, while the art direction is picked. */
function carStyleFromUrl(): CarStyle {
  const name = new URLSearchParams(window.location.search).get('cars') as CarStyle | null;
  return name && CAR_STYLES.includes(name) ? name : 'modern';
}

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e as T;
}

export function startGame(): void {
  const canvas = el<HTMLCanvasElement>('track');
  let camera = cameraFromUrl();
  let carStyle = carStyleFromUrl();
  const renderer = createRenderer(canvas, camera, carStyle);
  const overlay = el('overlay');
  const menu = el('menu');
  const results = el('results');
  const say = el('say');
  const low = el<HTMLButtonElement>('btn-low');
  const high = el<HTMLButtonElement>('btn-high');
  const push = el<HTMLButtonElement>('btn-push');
  const brake = el<HTMLButtonElement>('btn-brake');
  const hud = {
    pos: el('hud-pos'),
    of: el('hud-of'),
    lap: el('hud-lap'),
    mph: el('hud-mph'),
    carMeter: el('car-meter'),
    carLabel: el('car-label'),
    carFill: el('car-fill'),
    tireMeter: el('tire-meter'),
    tireLabel: el('tire-label'),
    tireFill: el('tire-fill'),
    draftMeter: el('draft-meter'),
    draftLabel: el('draft-label'),
    draftFill: el('draft-fill'),
    spotLow: el('spot-low'),
    spotHigh: el('spot-high'),
  };

  const board = createBoard(el('board'));
  let difficulty: Difficulty = 'rookie';
  let fieldSize: FieldSize = 10;
  let race: RaceState = newRace();
  let running = false;
  const loop = createFixedStep();
  let prevS = new Float64Array(race.cars.length);
  let prevLane = new Float64Array(race.cars.length);
  let sayTimer = 0;
  let hudKey = '';

  function newRace(): RaceState {
    // The seed comes from the clock here, outside the sim; the race itself is deterministic.
    const seed = (Date.now() ^ (performance.now() * 1000)) >>> 0;
    return createRace({
      seed,
      difficulty,
      fieldSize,
      laps: LAPS,
      playerSlot: startSlot(fieldSize),
      aiNumbers: fieldFor(fieldSize).map((d) => d.number),
      aiTraits: fieldFor(fieldSize).map((d) => ({ rating: d.rating, style: d.style })),
      playerNumber: PLAYER.number,
    });
  }

  function snapshot() {
    if (prevS.length !== race.cars.length) {
      prevS = new Float64Array(race.cars.length);
      prevLane = new Float64Array(race.cars.length);
    }
    for (const c of race.cars) {
      prevS[c.id] = c.s;
      prevLane[c.id] = c.lane;
    }
  }

  function start() {
    enterFullscreen();
    race = newRace();
    snapshot();
    loop.carry = 0;
    running = true;
    hudKey = '';
    overlay.hidden = true;
    setPushHeld(false);
    setBrakeHeld(false);
  }

  /**
   * In a phone browser tab, go full screen and hold landscape when a race starts
   * (Android allows both; iPhone Safari ignores them, and the installed app is
   * already full screen). Only on touch screens, so desktop play isn't disturbed.
   */
  function enterFullscreen() {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const standalone = window.matchMedia(
      '(display-mode: fullscreen), (display-mode: standalone)',
    ).matches;
    if (!touch || standalone || document.fullscreenElement) return;
    const root = document.documentElement;
    if (!root.requestFullscreen) return;
    root
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        return orientation.lock?.('landscape');
      })
      .catch(() => {
        // Not allowed here; the game still plays in the tab.
      });
  }

  function showCallout(text: string, seconds: number) {
    say.textContent = text;
    say.classList.add('on');
    sayTimer = seconds;
  }

  function nudge(b: HTMLElement) {
    b.classList.remove('nope');
    void b.offsetWidth;
    b.classList.add('nope');
  }

  function handleEvents() {
    for (const e of drainEvents(race)) {
      if (e.type === 'blocked') nudge(e.dir < 0 ? low : high);
      if (e.type === 'finished') finish(e.position, e.out);
      const c = calloutFor(e, race);
      if (c) showCallout(c.text, c.seconds);
    }
  }

  function finish(pos: number, out: boolean) {
    running = false;
    setPushHeld(false);
    setBrakeHeld(false);
    const startPos = startSlot(fieldSize) + 1;
    const moved =
      pos < startPos
        ? `Gained ${startPos - pos} ${startPos - pos === 1 ? 'spot' : 'spots'}`
        : pos > startPos
          ? `Lost ${pos - startPos} ${pos - startPos === 1 ? 'spot' : 'spots'}`
          : 'Held position';
    const extra =
      difficulty !== 'rookie'
        ? ` Contact: ${race.stats.contacts}. Damage: ${Math.round(race.player.damage)}%. Tires left: ${Math.round(race.player.tire)}%.`
        : '';
    const other = difficulty === 'rookie' ? 'Pro' : 'Rookie';
    results.innerHTML = '';
    const big = document.createElement('p');
    big.className = 'big px';
    big.textContent = `P${pos}`;
    const h = document.createElement('h2');
    h.className = 'px';
    h.textContent = out ? 'Too much damage. Your race is over.' : finishLine(pos);
    const p = document.createElement('p');
    p.textContent = `${moved} from P${startPos}. Slingshots: ${race.stats.slingshots}.${extra}`;
    const row = document.createElement('div');
    row.className = 'row';
    const again = document.createElement('button');
    again.className = 'go px';
    again.textContent = 'Race again';
    again.onclick = start;
    const swap = document.createElement('button');
    swap.className = 'ghost px';
    swap.textContent = `Try ${other}`;
    swap.onclick = () => {
      setDifficulty(difficulty === 'rookie' ? 'pro' : 'rookie');
      start();
    };
    row.append(again, swap);
    results.append(big, h, p, row);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    again.focus({ preventScroll: true });
  }

  function updateHud() {
    const P = playerCar(race);
    const lap = currentLap(race);
    const pos = position(race, P);
    const live = race.phase === 'race';
    const ls = live ? spotter(race, -1) : 'clear';
    const hs = live ? spotter(race, 1) : 'clear';
    const tire = race.player.tire;
    const meter = race.player.meter;
    const key = [
      pos,
      lap,
      Math.round(P.v),
      Math.round(tire),
      Math.round(race.player.damage),
      Math.round(meter),
      ls,
      hs,
      difficulty,
    ].join('|');
    if (key === hudKey) return;
    hudKey = key;
    hud.pos.textContent = `P${pos}`;
    hud.of.textContent = `/${race.cars.length}`;
    hud.lap.textContent = `${lap}/${race.config.laps}`;
    hud.mph.textContent = `${Math.round(toMph(P.v))}`;
    // Rookie damage is cosmetic and there's no tire wear, so there's nothing to watch.
    const health = 100 - race.player.damage;
    hud.carMeter.hidden = difficulty === 'rookie';
    hud.carLabel.textContent = `Car ${Math.round(health)}%`;
    hud.carFill.style.width = `${health}%`;
    hud.carFill.style.backgroundColor =
      health > 70 ? color.clear : health > 35 ? color.caution : color.danger;
    hud.tireMeter.hidden = difficulty === 'rookie';
    hud.tireLabel.textContent = `Tires ${Math.round(tire)}%`;
    hud.tireFill.style.width = `${tire}%`;
    hud.tireFill.style.backgroundColor =
      tire > 55 ? color.clear : tire > 25 ? color.caution : color.danger;
    hud.draftFill.style.width = `${meter}%`;
    const full = meter >= 100;
    hud.draftMeter.classList.toggle('full', full);
    hud.draftLabel.textContent = full ? 'Slingshot ready: change lanes' : 'Draft';
    for (const [b, s, st, word] of [
      [low, hud.spotLow, ls, 'low'],
      [high, hud.spotHigh, hs, 'high'],
    ] as const) {
      b.classList.toggle('car', st === 'car');
      b.classList.toggle('wall', st === 'wall');
      b.classList.toggle('sling', full);
      s.textContent =
        st === 'car'
          ? `Car ${word}`
          : st === 'wall'
            ? word === 'low'
              ? 'Apron'
              : 'Wall'
            : full
              ? 'Slingshot'
              : 'Clear';
    }
  }

  // Input.
  function setPushHeld(down: boolean) {
    push.classList.toggle('on', down);
    if (running) setPush(race, down);
  }
  function setBrakeHeld(down: boolean) {
    brake.classList.toggle('on', down);
    if (running) setBrake(race, down);
  }
  function shift(dir: -1 | 1) {
    if (running) shiftLane(race, dir);
  }
  function setDifficulty(d: Difficulty) {
    difficulty = d;
    document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.difficulty === d));
    });
    if (!running) {
      race = newRace();
      snapshot();
    }
    hudKey = '';
  }

  for (const [b, d] of [
    [low, -1],
    [high, 1],
  ] as const) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      shift(d);
    });
    b.addEventListener('click', (e) => {
      if (e.detail === 0) shift(d); // keyboard activation
    });
  }
  // Gas and Brake are hold buttons.
  for (const [b, set] of [
    [push, setPushHeld],
    [brake, setBrakeHeld],
  ] as const) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // Capture can fail if the pointer is already gone; holding still works.
      }
      set(true);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      b.addEventListener(ev, () => set(false));
    }
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  window.addEventListener('blur', () => {
    setPushHeld(false);
    setBrakeHeld(false);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
      if (running) {
        e.preventDefault();
        setPushHeld(true);
      }
      return;
    }
    if (e.key === 'Shift' || e.key === 's' || e.key === 'S') {
      if (running) setBrakeHeld(true);
      return;
    }
    if (e.repeat) return;
    if (['ArrowLeft', 'ArrowDown', 'a', 'A'].includes(e.key)) {
      if (running) e.preventDefault();
      shift(-1);
    } else if (['ArrowRight', 'ArrowUp', 'd', 'D'].includes(e.key)) {
      if (running) e.preventDefault();
      shift(1);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') setPushHeld(false);
    if (e.key === 'Shift' || e.key === 's' || e.key === 'S') setBrakeHeld(false);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((b) => {
    b.addEventListener('click', () =>
      setDifficulty(b.dataset.difficulty === 'pro' ? 'pro' : 'rookie'),
    );
  });
  document.querySelectorAll<HTMLButtonElement>('[data-field]').forEach((b) => {
    b.addEventListener('click', () => {
      const n = Number(b.dataset.field);
      fieldSize = FIELD_SIZES.find((f) => f === n) ?? 10;
      document.querySelectorAll<HTMLButtonElement>('[data-field]').forEach((o) => {
        o.setAttribute('aria-pressed', String(o === b));
      });
      el('menu-sub').textContent =
        `${FIELD_WORDS[fieldSize]} cars, double file. You start P${startSlot(fieldSize) + 1}.`;
      if (!running) {
        race = newRace();
        snapshot();
      }
      hudKey = '';
    });
  });
  // C cycles the camera distance (a testing aid while the distance is being picked).
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'c' && e.key !== 'C') return;
    const names = Object.keys(CAMERAS) as CameraName[];
    camera = names[(names.indexOf(camera) + 1) % names.length] ?? DEFAULT_CAMERA;
    renderer.setCamera(camera);
    showCallout(`Camera: ${camera}`, 1);
  });
  // V cycles the car look (a testing aid while the art direction is picked).
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'v' && e.key !== 'V') return;
    carStyle = CAR_STYLES[(CAR_STYLES.indexOf(carStyle) + 1) % CAR_STYLES.length] ?? 'modern';
    renderer.setCarStyle(carStyle);
    showCallout(`Cars: ${carStyle}`, 1);
  });
  el('btn-go').addEventListener('click', start);

  // Frame loop: whole 60 Hz sim ticks, then draw between the last two.
  let last = performance.now();
  function frame(t: number) {
    const elapsed = Math.max(0, (t - last) / 1000);
    last = t;
    let alpha = 1;
    if (running) {
      const a = advance(loop, elapsed, tuning.SIM_DT);
      for (let i = 0; i < a.steps && running; i++) {
        snapshot();
        step(race);
        handleEvents();
      }
      alpha = running ? a.alpha : 1;
    }
    if (sayTimer > 0 && (sayTimer -= elapsed) <= 0) say.classList.remove('on');
    renderer.draw({ race, prevS, prevLane, alpha, dt: elapsed, now: t });
    updateHud();
    board.update(race);
    requestAnimationFrame(frame);
  }
  snapshot();
  requestAnimationFrame(frame);
}
