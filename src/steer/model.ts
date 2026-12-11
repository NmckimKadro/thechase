/**
 * Free steering test (Nolan, 2026-12-11): a race with no lanes. Each car has a
 * place across the track (`lat`), a heading against the track (`th`) and a
 * speed, and it turns only as far as its tires grip. Too much speed for the
 * line pushes the car up the track (tight); a rear that lets go starts a slide
 * (loose) that grows into a spin unless you steer against it or lift.
 *
 * This is a prototype beside the game, not the game's sim: nothing in
 * src/sim/ uses it. It keeps the same rules as the sim anyway: no DOM, a
 * seeded RNG, and a fixed 60 Hz step.
 */
import { createRng, nextFloat, type Rng } from '../sim/rng';
import type { Track } from '../sim/track';
import { at, worldFor, type World } from '../render/world';

export const DT = 1 / 60;
export const CAR_LENGTH = 13;
export const CAR_WIDTH = 7;
/** One unit a second is about 1.955 mph (the game's 88 units a second is 172 mph). */
export const MPH_PER_UNIT = 172 / 88;

/** Every number that shapes how the car drives, in one place for tuning. */
/** The test's tracks are this much bigger than the game's, and this much wider (Nolan: more room to drive). */
export const SIZE = { length: 2, width: 1.9 };

/** The game's track, scaled up for the test. */
export function bigTrack(t: Track): Track {
  return {
    ...t,
    id: t.id,
    straight: t.straight * SIZE.length,
    radius: t.radius * SIZE.length,
    length: t.length * SIZE.length,
    startLine: t.startLine * SIZE.length,
  };
}

export const STEER = {
  /** Thrust at full gas, as a share of top speed per second. */
  thrust: 0.34,
  /** Braking, units per second per second. */
  brake: 52,
  /** Rolling drag with the gas off, units per second per second. */
  coast: 5,
  /** Full steering asks for this share of the grip on top of the curve. */
  steerReach: 1.25,
  /** Most yaw a car can make at low speed, radians a second. */
  maxYaw: 1.6,
  /** Front and rear grip against the track's grip at the balanced setup. */
  frontGrip: 1,
  rearGrip: 1.04,
  /** Per setup step from -2 (tight) to +2 (loose): front grip up, rear grip down. */
  setupFront: 0.022,
  setupRear: 0.035,
  /** Lifting moves weight forward: more front grip, less rear. */
  liftFront: 0.05,
  liftRear: 0.06,
  /** Braking does the same, harder. */
  brakeFront: 0.08,
  brakeRear: 0.14,
  /** Gas in a turn takes a little from the rear. */
  gasRear: 0.03,
  /** How fast a slide grows per share over the rear's grip, radians a second. */
  slipGrow: 1.5,
  /** How fast a slide settles once the rear grips again, radians a second. */
  slipSettle: 0.45,
  /** Extra settling per unit of steering against the slide. */
  catchGain: 2.2,
  /** Yaw the slide adds, per radian of slide, radians a second. */
  slipYaw: 1.3,
  /** A slide past this many radians is a spin. */
  spinAt: 0.34,
  spinSeconds: 2.2,
  /** Speed lost to pushing, per unit of lateral demand over the front's grip. */
  pushScrub: 0.35,
  /** Speed lost to sliding, share of speed per radian per second. */
  slipScrub: 0.9,
  /** Draft: drag cut at its strongest, its reach in units, and dirty air's reach. */
  draftDrag: 0.14,
  draftReach: { short: 35, intermediate: 55, superspeedway: 85 },
  /** A car with one right behind it gets a little push too (superspeedways mostly). */
  pushedDrag: 0.05,
  /** Dirty air in a turn takes this share of the front's grip right behind a car. */
  dirtyAir: 0.1,
  dirtyReach: 40,
  /** Grip gained toward the wall (progressive banking), share at the wall. */
  wallGrip: 0.03,
  /** The apron grips this share; the grass below it less. */
  apronGrip: 0.9,
  grassGrip: 0.55,
  grassDrag: 30,
  /** Damage takes this share of grip at 100. */
  damageGrip: 0.12,
  /** Damage cuts top speed by this share at 100. */
  damageSpeed: 0.06,
} as const;

/** Per track: the speed and grip the test uses. Corner is the turn's speed against top speed. */
export interface TrackFeel {
  top: number;
  corner: number;
}

export const FEEL: Record<string, TrackFeel> = {
  'lone-pine': { top: 95, corner: 0.85 },
  'cedar-hollow': { top: 68, corner: 0.8 },
  'blue-ridge': { top: 56, corner: 0.56 },
  bayshore: { top: 104, corner: 1.0 },
};

export type Assist = 'full' | 'half' | 'off';
export const ASSIST: Record<Assist, number> = { full: 1, half: 0.6, off: 0 };

/** How good the other drivers are: a shift in the share of grip they dare use. */
export type Level = 'rookie' | 'pro' | 'legend';
export const LEVEL: Record<Level, number> = { rookie: -0.05, pro: 0, legend: 0.01 };

/** The rolling start: the field paces two by two at this share of top speed. */
export const PACE = 0.55;
export const COUNTDOWN = 3;

export interface Inputs {
  /** -1 to 1: positive turns left (down the track). */
  steer: number;
  /** Where across the track to drive (units from the centerline), when the car steers itself. */
  aim?: number;
  gas: number;
  brake: number;
}

export interface AiBrain {
  /** Where it likes to run in the turns and on the straights, -1 (bottom) to 1 (wall). */
  turnLine: number;
  straightLine: number;
  /** Share of the grip it uses: its skill. */
  margin: number;
  /** Lateral place it is aiming for right now (units). */
  target: number;
  /** Seconds left committed to a pass, and the side: -1 low, 1 high. */
  passTime: number;
  passSide: number;
  /** The car it's passing, while committed. */
  passing?: number | undefined;
}

export interface SCar {
  id: number;
  num: string;
  isPlayer: boolean;
  s: number;
  lat: number;
  th: number;
  v: number;
  /** Rear slide, radians: positive means the rear is out in a left turn. */
  slip: number;
  spin: number;
  damage: number;
  draft: number;
  dirty: number;
  /** -1 to 1 for the HUD: how close the front (negative) or rear (positive) is to letting go. */
  balance: number;
  /** Speed lost this tick to pushing, for the HUD. */
  pushing: number;
  input: Inputs;
  ai: AiBrain | null;
  /** The tick it crossed the line for each lap. */
  lapTicks: number[];
  finished: number;
}

export type Phase = 'countdown' | 'race' | 'done';

export interface SteerEvent {
  kind: 'green' | 'lap' | 'loose' | 'push' | 'spin' | 'wall' | 'contact' | 'finished';
  car: number;
  value?: number;
}

export interface SteerRace {
  track: Track;
  world: World;
  feel: TrackFeel;
  /** Grip at the track's tightest turn, units a second a second. */
  grip: number;
  /** Half the racing surface, from the centerline to the wall line. */
  edge: number;
  laps: number;
  tick: number;
  phase: Phase;
  clock: number;
  cars: SCar[];
  player: SCar;
  /** Setup, -2 (tight) to 2 (loose). */
  setup: number;
  assist: Assist;
  rng: Rng;
  events: SteerEvent[];
  order: SCar[];
}

export interface SteerSetup {
  track: Track;
  seed: number;
  field: number;
  laps: number;
  playerSlot: number;
  setup: number;
  assist: Assist;
  level?: Level;
}

const NUMBERS = [
  '3',
  '5',
  '9',
  '11',
  '12',
  '17',
  '19',
  '20',
  '22',
  '24',
  '42',
  '45',
  '48',
  '54',
  '7',
  '1',
  '2',
  '6',
  '8',
  '10',
  '14',
  '16',
  '21',
  '23',
];

export function createSteerRace(cfg: SteerSetup): SteerRace {
  const track = bigTrack(cfg.track);
  const world = worldFor(track);
  const feel = FEEL[track.id] ?? { top: 95, corner: 0.85 };
  let kmax = 0;
  for (const k of world.k) kmax = Math.max(kmax, k);
  const grip = (feel.corner * feel.top) ** 2 * kmax;
  const edge = ((track.lanes * track.laneWidth) / 2) * SIZE.width + 0.5;
  const rng = createRng(cfg.seed);
  const pace = feel.top * PACE;
  const cars: SCar[] = [];
  const slot = Math.max(0, Math.min(cfg.field - 1, cfg.playerSlot));
  let ai = 0;
  for (let i = 0; i < cfg.field; i++) {
    const row = Math.floor(i / 2);
    const isPlayer = i === slot;
    const num = isPlayer ? '88' : (NUMBERS[ai++ % NUMBERS.length] ?? '0');
    const brain: AiBrain | null = isPlayer
      ? null
      : {
          turnLine: -0.75 + nextFloat(rng) * 1.3,
          straightLine: -0.2 + nextFloat(rng) * 1.1,
          // The front of the grid is the better drivers, with some mixing.
          margin:
            0.985 - (i / cfg.field) * 0.03 - nextFloat(rng) * 0.015 + LEVEL[cfg.level ?? 'pro'],
          target: 0,
          passTime: 0,
          passSide: 1,
        };
    cars.push({
      id: i,
      num,
      isPlayer,
      // Rolling start: placed so the front row reaches the line at the green.
      s: track.startLine - 16 - row * 20 - pace * COUNTDOWN,
      lat: i % 2 === 0 ? -edge * 0.4 : edge * 0.4,
      th: 0,
      v: pace,
      slip: 0,
      spin: 0,
      damage: 0,
      draft: 0,
      dirty: 0,
      balance: 0,
      pushing: 0,
      input: { steer: 0, gas: 0, brake: 0 },
      ai: brain,
      lapTicks: [],
      finished: 0,
    });
  }
  const player = cars[slot];
  if (!player) throw new Error('no player car');
  return {
    track,
    world,
    feel,
    grip,
    edge,
    laps: cfg.laps,
    tick: 0,
    phase: 'countdown',
    clock: 0,
    cars,
    player,
    setup: cfg.setup,
    assist: cfg.assist,
    rng,
    events: [],
    order: [...cars],
  };
}

/** Curvature of the track at distance s and lateral place lat. */
function curveAt(race: SteerRace, s: number, lat: number): number {
  const k = at(race.world, s).k;
  return k / (1 + lat * k);
}

/** Grip at this place across the track, before setup and weight. */
function gripAt(race: SteerRace, lat: number): number {
  const e = race.edge;
  if (lat < -e - 6) return race.grip * STEER.grassGrip;
  if (lat < -e) return race.grip * STEER.apronGrip;
  return race.grip * (1 + (STEER.wallGrip * (lat + e)) / (2 * e));
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Distance from a to b along the lap, -L/2 to L/2. */
export function gap(race: SteerRace, a: SCar, b: SCar): number {
  const L = race.world.length;
  const d = b.s - a.s;
  return d - L * Math.round(d / L);
}

/** Progress past the start line, used for the running order and laps. */
export function progress(race: SteerRace, c: SCar): number {
  return c.s - race.track.startLine;
}

export function currentLap(race: SteerRace, c: SCar): number {
  return clamp(Math.floor(progress(race, c) / race.world.length) + 1, 1, race.laps);
}

/** The fastest a car can take the curve at s on line lat, with a share of the grip. */
function cornerSpeed(race: SteerRace, s: number, lat: number, share: number): number {
  const k = curveAt(race, s, lat);
  if (k < 1e-5) return Infinity;
  return Math.sqrt((gripAt(race, lat) * share) / k);
}

function aiDrive(race: SteerRace, c: SCar): void {
  const b = c.ai;
  if (!b) return;
  const e = race.edge;
  // The line: its turn line through the corners, its straight line between, blended
  // by how much turn is just ahead so it swoops in and out.
  let bend = 0;
  for (let d = 0; d <= 120; d += 20) bend = Math.max(bend, at(race.world, c.s + 50 + d).k);
  const turnShare = clamp(bend * 95 * SIZE.length, 0, 1);
  let want = (b.straightLine * (1 - turnShare) + b.turnLine * turnShare) * e * 0.75;

  // Traffic: stuck behind a car, pick a side and go; stay off a car alongside.
  let ahead: SCar | null = null;
  let aheadGap = Infinity;
  for (const o of race.cars) {
    if (o === c) continue;
    const g = gap(race, c, o);
    if (g > 0 && g < 50 && Math.abs(o.lat - c.lat) < CAR_WIDTH * 1.1 && g < aheadGap) {
      ahead = o;
      aheadGap = g;
    }
  }
  b.passTime = Math.max(0, b.passTime - DT);
  if (ahead && b.passTime <= 0 && (ahead.v < c.v + 1 || aheadGap < 22)) {
    const roomLow = ahead.lat + e > CAR_WIDTH * 1.3;
    const roomHigh = e - ahead.lat > CAR_WIDTH * 1.3;
    // Into a turn the bottom is the short way round; otherwise mix it up.
    const lowFirst = turnShare > 0.3 ? 0.8 : 0.55;
    b.passSide = roomLow && (!roomHigh || nextFloat(race.rng) < lowFirst) ? -1 : 1;
    b.passTime = 2.5 + nextFloat(race.rng) * 1.5;
    b.passing = ahead.id;
  }
  const mark = b.passTime > 0 && b.passing !== undefined ? race.cars[b.passing] : undefined;
  if (mark) {
    want = mark.lat + b.passSide * CAR_WIDTH * 1.35;
    // Stay committed while there's still a run or an overlap; done once clear.
    const g = gap(race, c, mark);
    if (g < -CAR_LENGTH - 2) b.passTime = 0;
    else if (g < CAR_LENGTH + 8) b.passTime = Math.max(b.passTime, 0.5);
  } else b.passing = undefined;
  for (const o of race.cars) {
    if (o === c) continue;
    const g = gap(race, c, o);
    if (Math.abs(g) > CAR_LENGTH + 3) continue;
    const side = o.lat - c.lat;
    if (Math.abs(side) < CAR_WIDTH * 1.25) {
      // Someone is alongside: don't squeeze them, hold a car's width off.
      want =
        side > 0
          ? Math.min(want, o.lat - CAR_WIDTH * 1.2)
          : Math.max(want, o.lat + CAR_WIDTH * 1.2);
    }
  }
  b.target = clamp(want, -e + CAR_WIDTH / 2 + 0.5, e - CAR_WIDTH / 2 - 0.5);

  // Speed: the slowest corner speed it can still brake for over the next stretch.
  const share = b.margin * (1 - STEER.dirtyAir * c.dirty * 0.6);
  let target = race.feel.top * 1.2;
  const reach = (c.v * c.v) / (2 * STEER.brake * 0.7) + 30;
  for (let d = 0; d <= reach; d += 6) {
    const lat = d < 20 ? c.lat : b.target;
    const lim = cornerSpeed(race, c.s + d, lat, share);
    if (lim === Infinity) continue;
    target = Math.min(target, Math.sqrt(lim * lim + 2 * STEER.brake * 0.7 * d));
  }
  // Don't drive into the back of the car ahead.
  if (ahead && aheadGap < CAR_LENGTH + 10)
    target = Math.min(
      target,
      ahead.v + (b.passTime > 0 ? 1 : -0.5) + (aheadGap - CAR_LENGTH - 4) * 0.3,
    );
  const dv = target - c.v;
  c.input.gas = dv > 0.5 ? 1 : dv > -0.5 ? 0.4 : 0;
  c.input.brake = dv < -1.5 ? clamp(-dv / 8, 0, 1) : 0;
}

/** The yaw rate a car asks for this tick, radians a second (positive turns left). */
function yawWanted(race: SteerRace, c: SCar, k: number, A: number): number {
  const v = Math.max(c.v, 8);
  const aim = c.ai ? c.ai.target : c.input.aim;
  if (aim !== undefined) {
    const look = 22 + c.v * 0.5;
    const thWant = Math.atan2(aim - c.lat, look);
    // θ' = k v − r, so to bring θ to thWant: r = k v + gain (θ − thWant). The AI
    // catches slides fully; aiming your thumb catches them halfway.
    return k * c.v + 3.2 * (c.th - thWant) - c.slip * (c.ai ? 2.4 : 1.2);
  }
  const assist = ASSIST[race.assist];
  return assist * k * c.v + (c.input.steer * A * STEER.steerReach) / v;
}

function drive(race: SteerRace, c: SCar): void {
  const k = curveAt(race, c.s, c.lat);
  const scale = 1 + c.lat * at(race.world, c.s).k;
  const top = race.feel.top * (1 - (STEER.damageSpeed * c.damage) / 100);
  const A = gripAt(race, c.lat) * (1 - (STEER.damageGrip * c.damage) / 100);
  const inp = c.input;

  if (c.spin > 0) {
    // Spinning: no control, the car slides on and bleeds speed.
    c.spin = Math.max(0, c.spin - DT);
    c.v = Math.max(0, c.v - 34 * DT);
    c.slip += 4 * DT * Math.sign(c.slip || 1);
    c.th *= 0.97;
    if (c.spin === 0) {
      c.slip = 0;
      c.th = 0;
    }
  } else {
    // Speed: thrust against drag, which the draft cuts.
    const F = STEER.thrust * race.feel.top;
    const drag = (F / (top * top)) * (1 - STEER.draftDrag * c.draft * race.track.draft);
    const brake = inp.brake * STEER.brake;
    const offTrack = c.lat < -race.edge - 6 ? STEER.grassDrag : 0;
    const acc = inp.gas * F - drag * c.v * c.v - brake - (1 - inp.gas) * STEER.coast - offTrack;
    c.v = Math.max(0, c.v + acc * DT);

    // Grip at each end, from setup, weight and air.
    const lift = 1 - inp.gas;
    const turning = Math.min(1, (Math.abs(k) * c.v * c.v) / A);
    const setup = c.ai ? 0 : race.setup;
    const front =
      A *
      (STEER.frontGrip + STEER.setupFront * setup) *
      (1 + STEER.liftFront * lift + STEER.brakeFront * inp.brake) *
      (1 - STEER.dirtyAir * c.dirty);
    const rear =
      A *
      (STEER.rearGrip - STEER.setupRear * setup) *
      (1 - STEER.liftRear * lift * turning - STEER.brakeRear * inp.brake * turning) *
      (1 - STEER.gasRear * inp.gas * turning);

    const v = Math.max(c.v, 8);
    let r = yawWanted(race, c, k, A);
    r = clamp(r, -STEER.maxYaw, STEER.maxYaw);
    const want = r * c.v;
    // The front can only turn the car as hard as it grips: past that it pushes.
    c.pushing = 0;
    if (Math.abs(want) > front) {
      c.pushing = Math.abs(want) - front;
      r = (Math.sign(want) * front) / v;
      c.v = Math.max(0, c.v - STEER.pushScrub * c.pushing * DT);
    }
    const used = Math.abs(r * c.v);
    // The rear: over its grip, the slide grows; under it, the slide settles,
    // faster with the wheel turned against it.
    if (used > rear) {
      c.slip += Math.sign(r) * ((used - rear) / rear) * STEER.slipGrow * DT * 10;
    } else if (c.slip !== 0) {
      const against = c.ai
        ? 1
        : inp.aim !== undefined
          ? 0.5
          : Math.max(0, -Math.sign(c.slip) * inp.steer);
      const settle = (STEER.slipSettle + STEER.catchGain * against) * DT;
      c.slip = Math.abs(c.slip) <= settle ? 0 : c.slip - Math.sign(c.slip) * settle;
    }
    r += c.slip * STEER.slipYaw;
    c.v = Math.max(0, c.v - STEER.slipScrub * Math.abs(c.slip) * c.v * DT);
    const frontUse = Math.abs(want) / front;
    const rearUse = used / rear + Math.abs(c.slip) * 3;
    c.balance = rearUse >= frontUse ? Math.min(1, rearUse) : -Math.min(1, frontUse);
    if (Math.abs(c.slip) > STEER.spinAt) {
      c.spin = STEER.spinSeconds;
      c.damage = Math.min(100, c.damage + 6);
      race.events.push({ kind: 'spin', car: c.id });
    }
    c.th += (k * c.v * Math.cos(c.th) - r) * DT;
    c.th = clamp(c.th, -1.2, 1.2);
  }

  c.lat += c.v * Math.sin(c.th) * DT;
  c.s += (c.v * Math.cos(c.th) * DT) / scale;

  // The wall: glance off it, harder hits cost more.
  const wall = race.edge - CAR_WIDTH / 2;
  if (c.lat > wall) {
    const hit = Math.sin(Math.max(0, c.th)) * c.v;
    c.lat = wall;
    c.th = -Math.abs(c.th) * 0.25;
    c.v *= 1 - Math.min(0.5, hit / 90);
    if (hit > 4) {
      c.damage = Math.min(100, c.damage + hit * 0.9);
      race.events.push({ kind: 'wall', car: c.id, value: hit });
    }
    c.slip *= 0.5;
  }
  const inside = -race.edge - 14;
  if (c.lat < inside) {
    c.lat = inside;
    c.th = Math.abs(c.th) * 0.2;
  }
}

/** Draft and dirty air from the cars ahead. */
function air(race: SteerRace): void {
  const reach = STEER.draftReach[race.track.kind];
  for (const c of race.cars) {
    let draft = 0;
    let dirty = 0;
    let pushed = 0;
    for (const o of race.cars) {
      if (o === c) continue;
      const g = gap(race, c, o);
      const side = Math.abs(o.lat - c.lat);
      if (g > CAR_LENGTH && g < reach && side < CAR_WIDTH) {
        draft = Math.max(draft, (1 - (g - CAR_LENGTH) / reach) * (1 - side / CAR_WIDTH / 2));
      }
      if (g > CAR_LENGTH && g < STEER.dirtyReach && side < CAR_WIDTH * 1.2) {
        dirty = Math.max(dirty, 1 - (g - CAR_LENGTH) / STEER.dirtyReach);
      }
      if (g < -CAR_LENGTH && g > -CAR_LENGTH - 10 && side < CAR_WIDTH) pushed = 1;
    }
    const k = at(race.world, c.s).k;
    c.draft = Math.min(1, draft + pushed * (STEER.pushedDrag / STEER.draftDrag) * 0.5);
    // Dirty air only matters in the turns.
    c.dirty = dirty * clamp(k * 95 * SIZE.length, 0, 1);
  }
}

/** Cars touching: side by side they lean off each other, nose to tail they bump. */
function contact(race: SteerRace): void {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (!a) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (!b) continue;
      const g = gap(race, a, b);
      const side = b.lat - a.lat;
      const os = CAR_LENGTH - Math.abs(g);
      const ol = CAR_WIDTH - Math.abs(side);
      if (os <= 0 || ol <= 0) continue;
      if (ol < os * 0.6) {
        // Door to door: push apart, a little damage, a nudge in heading.
        const dir = Math.sign(side) || 1;
        a.lat -= (dir * ol) / 2;
        b.lat += (dir * ol) / 2;
        const rub = Math.abs(Math.sin(a.th) * a.v - Math.sin(b.th) * b.v);
        a.th -= dir * 0.04;
        b.th += dir * 0.04;
        if (rub > 3) {
          a.damage = Math.min(100, a.damage + rub * 0.25);
          b.damage = Math.min(100, b.damage + rub * 0.25);
          race.events.push({ kind: 'contact', car: a.id, value: rub });
          race.events.push({ kind: 'contact', car: b.id, value: rub });
        }
      } else {
        // Nose to tail: the back car gives its speed to the front one.
        const [back, front] = g > 0 ? [a, b] : [b, a];
        const close = back.v - front.v;
        const push = Math.abs(g) > 0 ? os : 0;
        back.s -= push * 0.6;
        front.s += push * 0.4;
        if (close > 0) {
          back.v -= close * 0.6;
          front.v += close * 0.45;
          // Hit off center in a turn and the front car's rear steps out.
          const off = (front.lat - back.lat) / CAR_WIDTH;
          const k = at(race.world, front.s).k;
          if (Math.abs(off) > 0.25 && k > 0.001) {
            front.slip += Math.sign(off || 1) * -close * 0.02 * Math.abs(off);
          }
          if (close > 4) {
            back.damage = Math.min(100, back.damage + close * 0.6);
            front.damage = Math.min(100, front.damage + close * 0.3);
            race.events.push({ kind: 'contact', car: back.id, value: close });
            race.events.push({ kind: 'contact', car: front.id, value: close });
          }
        }
      }
    }
  }
}

export function stepSteer(race: SteerRace): void {
  race.tick++;
  race.clock += DT;
  if (race.phase === 'countdown') {
    // Pace laps: two by two at pace speed, nobody drives yet.
    for (const c of race.cars) {
      c.s += c.v * DT;
      c.th = 0;
    }
    if (race.clock >= COUNTDOWN) {
      race.phase = 'race';
      race.clock = 0;
      race.events.push({ kind: 'green', car: race.player.id });
    }
    return;
  }
  for (const c of race.cars) {
    if (c.finished) {
      // Past the flag: cruise round on the line it's on.
      c.input = { steer: 0, gas: 0.3, brake: 0 };
      if (c.ai) c.ai.target = c.lat;
    } else if (c.ai) aiDrive(race, c);
  }
  air(race);
  for (const c of race.cars) {
    const before = Math.floor(progress(race, c) / race.world.length);
    const wasLoose = Math.abs(c.slip) > 0.12;
    const wasPush = c.pushing > 10;
    drive(race, c);
    if (c.isPlayer && !wasLoose && Math.abs(c.slip) > 0.12 && c.spin === 0)
      race.events.push({ kind: 'loose', car: c.id });
    if (c.isPlayer && !wasPush && c.pushing > 10) race.events.push({ kind: 'push', car: c.id });
    const after = Math.floor(progress(race, c) / race.world.length);
    if (after > before && after >= 0) {
      c.lapTicks.push(race.tick);
      if (after >= race.laps && !c.finished) {
        c.finished = race.tick;
        race.events.push({ kind: 'finished', car: c.id, value: finishPlace(race) });
      } else if (!c.finished && after > 0)
        race.events.push({ kind: 'lap', car: c.id, value: after + 1 });
    }
  }
  contact(race);
  race.order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finished - b.finished;
    if (a.finished || b.finished) return a.finished ? -1 : 1;
    return progress(race, b) - progress(race, a);
  });
  if (race.player.finished && race.phase === 'race') race.phase = 'done';
}

function finishPlace(race: SteerRace): number {
  return race.cars.filter((c) => c.finished).length;
}

export function position(race: SteerRace, c: SCar): number {
  return race.order.indexOf(c) + 1;
}

/** Each lap's time in seconds (the first runs from the green). */
export function lapTimes(race: SteerRace, c: SCar): number[] {
  const out: number[] = [];
  for (let i = 1; i < c.lapTicks.length; i++) {
    out.push(((c.lapTicks[i] ?? 0) - (c.lapTicks[i - 1] ?? 0)) / 60);
  }
  return out;
}

/** Cars beside this one, for the spotter: one overlapping on the low side, the high side. */
export function alongside(race: SteerRace, c: SCar): { low: boolean; high: boolean } {
  let low = false;
  let high = false;
  for (const o of race.cars) {
    if (o === c || Math.abs(gap(race, c, o)) > CAR_LENGTH + 4) continue;
    const side = o.lat - c.lat;
    if (Math.abs(side) > CAR_WIDTH * 1.8) continue;
    if (side < 0) low = true;
    else high = true;
  }
  return { low, high };
}

export function drainSteerEvents(race: SteerRace): SteerEvent[] {
  const e = race.events;
  race.events = [];
  return e;
}

export const toMph = (v: number) => v * MPH_PER_UNIT;
