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
  /** Wheelbase and the center of gravity's distance to each axle, units. */
  wheelbase: 8,
  cgA: 4,
  cgB: 4,
  /** Yaw inertia against a point mass at the axles (1 is a dumbbell). */
  yawInertia: 0.85,
  /** How fast a driver brings the nose back in line with the travel when catching a slide, per second. */
  catchGain: 3,
  /** How hard the driver (or AI) works the wheel to hold the yaw rate it wants, per second. */
  yawGain: 8,
  /** Most steering angle, radians (less at speed for the wheel). */
  maxSteer: 0.3,
  /** Slip angle at each tire's peak grip, radians (about 6 and 5 degrees). */
  peakFront: 0.1,
  peakRear: 0.09,
  /** Front and rear grip against the track's grip at the balanced setup. A
   * stock car is set up a touch tight: the front lets go first, which is safe. */
  frontGrip: 1.06,
  rearGrip: 1.12,
  /** Per setup step from -2 (tight) to +2 (loose): front grip up, rear grip down. */
  setupFront: 0.02,
  setupRear: 0.03,
  /** The tires' grip front to back (braking and drive), units a second a second. */
  longGrip: 110,
  /** Weight that moves to the front per share of that grip used braking, and to the rear on the gas. */
  transfer: 0.35,
  transferGas: 0.1,
  /** Braking at the front: the rest is at the rear. */
  brakeFront: 0.6,
  /** A heavier loaded tire grips this much less per share of load (load sensitivity). */
  loadSens: 0.5,
  /** How much of a slide "car steers itself" catches for you (the AI catches all of it). */
  aimCatch: 0.85,
  /** Steering lock when the driver (AI, or the car steering itself) is catching a slide: full opposite lock. */
  catchLock: 0.65,
  /** With the car steering itself, the most turn your aim can ask for, as a share of the grip. */
  aimGrip: 1.6,
  /** Body past this angle to its travel, with the rear sliding, is a spin. */
  spinAt: 0.6,
  spinSeconds: 4,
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
  /** Contact only hurts past a free closing speed: a rub or a tap costs nothing (Nolan: a little bump is OK). */
  rubFree: 6,
  rubDamage: 0.15,
  bumpFree: 8,
  bumpDamage: 0.4,
  /** How far from the wall AI cars aim to stay. */
  wallRoom: 2.5,
  /** The share of the brake AI cars plan their corner entry with (the rest is in hand for braking while turning). */
  aiBrakePlan: 0.55,
  /** The most an AI car aims up the track from where it is, in a turn. */
  aiEaseUp: 4,
  wallFree: 4,
  wallDamage: 0.6,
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
/**
 * Cautions: a spin brings out the yellow. The field slows for `hold` seconds, then
 * lines up two by two in running order for a rolling restart, one lap further on.
 * None in the first `quiet` seconds after a green or with fewer than `lapsLeft` laps to run.
 */
export const CAUTION = { hold: 2.5, quiet: 12, lapsLeft: 3 };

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
  /** Body heading against the track, radians (positive toward the wall), and yaw rate turning left. */
  psi: number;
  r: number;
  /** Travel minus body heading: positive means the rear is out in a left turn. */
  slip: number;
  /** How far past their peak the front and rear tires are (0 when gripping). */
  frontSlide: number;
  rearSlide: number;
  /** The most side force the front can make right now, and the rear's side force (for the steering). */
  frontMax: number;
  rearForce: number;
  /** How much turn the driver asks of the front against what it has (over 1: it can't). */
  demand: number;
  /** Acceleration along and across the travel, for the body's pitch and roll. */
  ax: number;
  ay: number;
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
  /** The highest lap index this car has reached (a shove back over the line doesn't count twice). */
  lapsDone: number;
  /** Laps that weren't run at speed (under caution): no lap time. */
  untimed: number[];
  /** This car's top speed and grip against an even car. */
  speed: number;
  grip: number;
  /** Damage it takes × this. */
  tough: number;
  finished: number;
}

export type Phase = 'countdown' | 'race' | 'done';

export interface SteerEvent {
  kind: 'green' | 'caution' | 'lap' | 'loose' | 'push' | 'spin' | 'wall' | 'contact' | 'finished';
  car: number;
  value?: number;
  /** For a contact: the other car's id. */
  other?: number;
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
  /** Race time in seconds, from the first green. */
  clock: number;
  /** Seconds into the countdown to a green. */
  count: number;
  /** Whether spins bring out the yellow, how many have, and the seconds left before the field lines up. */
  withCautions: boolean;
  cautions: number;
  yellow: number;
  /** The tick of the last green. */
  greenTick: number;
  cars: SCar[];
  player: SCar;
  /** Setup, -2 (tight) to 2 (loose). */
  setup: number;
  assist: Assist;
  rng: Rng;
  events: SteerEvent[];
  order: SCar[];
}

/** An AI car on the grid: its number and its driver's stars (1 to 5). */
export interface SteerEntry {
  num: string;
  stars: number;
  /** The team's car: pace away from an even car (0.01 is 1% more speed). */
  car?: number;
}

/** Your car against an even one (the team's shops, your ratings, the crew chief). */
export interface SteerCar {
  /** Top speed × this. */
  speed: number;
  /** Tire grip × this. */
  grip: number;
  /** Damage taken × this. */
  damage: number;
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
  /** Spins bring out the yellow and a restart (Pro and Legend in the game). */
  cautions?: boolean;
  /** The AI cars in grid order (the game's rosters). Without it, made-up numbers by grid spot. */
  entries?: SteerEntry[];
  /** The number on your car. */
  playerNum?: string;
  /** The car class's power: every speed × it (the Premier car is 1). */
  power?: number;
  /** Your car; an even car without it. */
  car?: SteerCar;
}

/** A star of driver is worth this much of the grip an AI car dares use. */
export const STAR_MARGIN = 0.012;

/**
 * How a track drives. The four test tracks were tuned by hand; the rest come
 * from the track itself: top speed from its mph, and the tightest turn's
 * speed from its radius and banking (v² = g R (μ + tan θ) / (1 − μ tan θ)).
 */
export function feelFor(track: Track, kmax: number): TrackFeel {
  const tuned = FEEL[track.id];
  if (tuned) return tuned;
  const top = track.mph * 0.55;
  const feet = MPH_PER_UNIT * 1.4667;
  const R = feet / Math.max(kmax, 1e-6);
  const bank = (track.banking * Math.PI) / 180;
  const mu = 1.05;
  const cornerSpeed = Math.sqrt((32.2 * R * (mu + Math.tan(bank))) / (1 - mu * Math.tan(bank)));
  const corner = Math.max(0.52, Math.min(1, cornerSpeed / feet / top));
  return { top, corner: track.kind === 'superspeedway' ? Math.max(corner, 0.95) : corner };
}

/** About how long a lap takes, for turning race minutes into laps. */
export function steerLapSeconds(track: Track, power = 1): number {
  const big = bigTrack(track);
  const world = worldFor(big);
  let kmax = 0;
  for (const k of world.k) kmax = Math.max(kmax, k);
  const feel = feelFor(big, kmax);
  // Straights near top speed, turns near the corner speed: about the mean of the two.
  // (Measured: races ran about 1.25 times a straight estimate, in traffic.)
  return (1.25 * world.length) / (feel.top * power * (0.55 + 0.45 * feel.corner));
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
  let kmax = 0;
  for (const k of world.k) kmax = Math.max(kmax, k);
  const base = feelFor(track, kmax);
  const feel = { top: base.top * (cfg.power ?? 1), corner: base.corner };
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
    const entry = isPlayer ? undefined : cfg.entries?.[ai];
    const num = isPlayer
      ? (cfg.playerNum ?? '88')
      : (entry?.num ?? NUMBERS[ai % NUMBERS.length] ?? '0');
    if (!isPlayer) ai++;
    // A roster driver's nerve comes from their stars; otherwise from the grid spot.
    const nerve = entry ? (5 - entry.stars) * STAR_MARGIN : (i / cfg.field) * 0.03;
    const brain: AiBrain | null = isPlayer
      ? null
      : {
          turnLine: -0.75 + nextFloat(rng) * 1.3,
          straightLine: -0.2 + nextFloat(rng) * 1.1,
          // The front of the grid is the better drivers, with some mixing.
          margin: 0.985 - nerve - nextFloat(rng) * 0.015 + LEVEL[cfg.level ?? 'pro'],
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
      psi: 0,
      r: 0,
      slip: 0,
      frontSlide: 0,
      rearSlide: 0,
      frontMax: 1,
      rearForce: 0,
      demand: 0,
      ax: 0,
      ay: 0,
      spin: 0,
      damage: 0,
      draft: 0,
      dirty: 0,
      balance: 0,
      pushing: 0,
      input: { steer: 0, gas: 0, brake: 0 },
      ai: brain,
      lapTicks: [],
      lapsDone: -1,
      untimed: [],
      speed: isPlayer ? (cfg.car?.speed ?? 1) : 1 + (entry?.car ?? 0),
      grip: isPlayer ? (cfg.car?.grip ?? 1) : 1,
      tough: isPlayer ? (cfg.car?.damage ?? 1) : 1,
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
    count: 0,
    withCautions: cfg.cautions ?? false,
    cautions: 0,
    yellow: 0,
    greenTick: 0,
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

/** A car's own grip at lat: the track's × its car. */
function carGrip(race: SteerRace, c: SCar, lat: number): number {
  return gripAt(race, lat) * c.grip;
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
  // In a turn the car is on the edge of its grip: it can ease up the track but
  // can't stop a quick move toward the wall, so it goes up a little at a time.
  if (turnShare > 0.3 && want > c.lat + STEER.aiEaseUp) want = c.lat + STEER.aiEaseUp;
  // Leave room at the wall: a car sent all the way up drifts into it.
  b.target = clamp(want, -e + CAR_WIDTH / 2 + 0.5, e - CAR_WIDTH / 2 - STEER.wallRoom);

  // Speed: the slowest corner speed it can still brake for over the next stretch.
  const share = b.margin * c.grip * (1 - STEER.dirtyAir * c.dirty * 0.6);
  let target = race.feel.top * 1.2;
  const reach = (c.v * c.v) / (2 * STEER.brake * STEER.aiBrakePlan) + 30;
  for (let d = 0; d <= reach; d += 6) {
    const lat = d < 20 ? c.lat : b.target;
    const lim = cornerSpeed(race, c.s + d, lat, share);
    if (lim === Infinity) continue;
    target = Math.min(target, Math.sqrt(lim * lim + 2 * STEER.brake * STEER.aiBrakePlan * d));
  }
  // Under the yellow: back off.
  if (race.yellow > 0) target = Math.min(target, race.feel.top * 0.6);
  // Don't drive into the back of the car ahead.
  if (ahead && aheadGap < CAR_LENGTH + 10)
    target = Math.min(
      target,
      // Never slower than a crawl while there's room: a stopped car ahead is driven around.
      Math.max(
        aheadGap > CAR_LENGTH + 2 ? 10 : 0,
        ahead.v + (b.passTime > 0 ? 1 : -0.5) + (aheadGap - CAR_LENGTH - 4) * 0.3,
      ),
    );
  const dv = target - c.v;
  c.input.gas = dv > 0.5 ? 1 : dv > -0.5 ? 0.4 : 0;
  c.input.brake = dv < -1.5 ? clamp(-dv / 8, 0, 1) : 0;
  // Asking more of the front than it has: lift until it bites again.
  // (Not when nearly stopped: a car can't turn until it rolls, so it must keep its gas.)
  if (c.demand > 1.05 && c.v > 18) {
    c.input.gas = 0;
    c.input.brake = Math.max(c.input.brake, clamp((c.demand - 1.3) * 0.5, 0, 0.3));
  }
  // The rear is sliding: off the brake, a breath of gas, and let the catch work.
  if (c.v > 18 && (c.rearSlide > 0.4 || Math.abs(c.psi - c.th) > 0.14)) {
    c.input.brake = 0;
    c.input.gas = Math.min(c.input.gas, 0.25);
  }
  c.input.brake = Math.min(c.input.brake, trailBrake(race, c));
}

/**
 * How much brake the tires have left while turning (the friction circle): all
 * of it in a straight line, less the harder the car is cornering.
 */
function trailBrake(race: SteerRace, c: SCar): number {
  const use = Math.min(1, Math.abs(c.ay) / Math.max(1, gripAt(race, c.lat)));
  return Math.max(0.15, Math.sqrt(1 - use * use));
}

/**
 * The tire's grip curve: lateral force (as a share of the most it can give)
 * against slip angle over the peak angle. It builds to the peak, then falls
 * off to 80%: past the peak a tire slides and gives less, which is what makes
 * a slide grow unless you catch it.
 */
export function tireCurve(x: number): number {
  const ax = Math.abs(x);
  const f = ax < 1 ? 2 * ax - ax * ax : 1 - 0.2 * Math.min(1, (ax - 1) / 1.5);
  return Math.sign(x) * f;
}

/** Steering angle for a target yaw rate: what a driver (or the AI) dials in. */
function steerFor(race: SteerRace, c: SCar, k: number, A: number, catchShare: number): number {
  const aim = c.ai ? c.ai.target : c.input.aim;
  const v = Math.max(c.v, 12);
  let rWant: number;
  if (aim !== undefined) {
    const look = 22 + c.v * 0.5;
    const thWant = Math.atan2(aim - c.lat, look);
    // θ' = k v − (lateral accel)/v: to bring θ to thWant, turn at k v + gain (θ − thWant).
    rWant = k * c.v + 3.2 * (c.th - thWant);
    // The aim can swing faster than the tires can follow (your thumb, or an AI
    // car far off its line into a turn): never ask for more turn than the grip
    // gives, so the car changes line instead of throwing the rear out.
    const most = (race.grip * STEER.aimGrip) / Math.max(c.v, 1);
    const cap = Math.max(most, Math.abs(k * c.v));
    rWant = clamp(rWant, -cap, cap);
  } else {
    // A wheel in your hand: half assist does part of the turn for you.
    const assist = ASSIST[race.assist];
    rWant = assist * k * c.v + (c.input.steer * A * STEER.steerReach) / v;
  }
  // The front slip angle that asks for that turn, kept at or under the peak
  // (a driver doesn't crank past where the front bites; it just won't turn more).
  // Catching a slide: turn less than the track until the nose lines up with
  // the travel again (that's the countersteer).
  rWant += STEER.catchGain * (c.psi - c.th) * catchShare;
  // Front force for the turn plus what it takes to bring the yaw rate there
  // against the rear's pull: Iz r' = a Ff − b Fr.
  const a = STEER.cgA;
  const b = STEER.cgB;
  const need = (STEER.yawInertia * a * b * STEER.yawGain * (rWant - c.r) + b * c.rearForce) / a;
  const ask = need / Math.max(1, c.frontMax * 0.5);
  c.demand = Math.abs(ask);
  const share = Math.max(-0.98, Math.min(0.98, ask));
  const alpha = Math.sign(share) * (1 - Math.sqrt(1 - Math.abs(share))) * STEER.peakFront;
  // β is the body against its travel; steering with it is the countersteer.
  const beta = c.psi - c.th;
  return clamp(
    beta * catchShare + (STEER.cgA * c.r) / v + alpha,
    -STEER.catchLock,
    STEER.catchLock,
  );
}

/**
 * One car for one tick: a single-track (bicycle) model in track coordinates.
 * The front and rear tires each make a side force from their own slip angle,
 * up to a limit set by the weight on them (braking and lifting move weight to
 * the front) and by what's left after the rear drives or either end brakes
 * (the friction circle). The car's body (`psi`) and its travel (`th`) are
 * separate, so a sliding car points one way and goes another.
 */
function drive(race: SteerRace, c: SCar): void {
  const top = race.feel.top * c.speed * (1 - (STEER.damageSpeed * c.damage) / 100);
  const inp = c.input;
  const L = STEER.wheelbase;
  const a = STEER.cgA;
  const b = STEER.cgB;
  const steps = 4;
  const h = DT / steps;
  const spinning = c.spin > 0;
  const gas = spinning ? 0 : inp.gas;
  const brakeIn = spinning ? 0.6 : inp.brake;

  for (let i = 0; i < steps; i++) {
    const k = curveAt(race, c.s, c.lat);
    const scale = 1 + c.lat * at(race.world, c.s).k;
    const A = carGrip(race, c, c.lat) * (1 - (STEER.damageGrip * c.damage) / 100);
    const v = Math.max(c.v, 1);

    // Longitudinal: thrust at the rear, brakes split front and rear, air drag.
    const F = STEER.thrust * race.feel.top;
    const drag = (F / (top * top)) * (1 - STEER.draftDrag * c.draft * race.track.draft);
    const drive = gas * F;
    const brake = brakeIn * STEER.brake;
    const offTrack = c.lat < -race.edge - 6 ? STEER.grassDrag * Math.min(1, c.v / 30) : 0;
    const ax = drive - brake - (1 - gas) * STEER.coast - drag * c.v * c.v;

    // Weight on each end, from what the tires do (not the air): braking loads
    // the front, gas the rear a little. A lift alone barely moves it, so letting
    // off only frees the car a touch.
    const tire = drive - brake - (1 - gas) * STEER.coast;
    const shift =
      tire < 0
        ? Math.min(0.2, (-tire / STEER.longGrip) * STEER.transfer)
        : -(tire / STEER.longGrip) * STEER.transferGas;
    const nF = 0.5 + shift;
    const nR = 0.5 - shift;
    const setup = c.ai ? 0 : race.setup;
    // Heavier loaded tires grip a little less per pound (load sensitivity).
    const loadF = nF * (1 - STEER.loadSens * (nF - 0.5));
    const loadR = nR * (1 - STEER.loadSens * (nR - 0.5));
    const muF = STEER.frontGrip * (1 + STEER.setupFront * setup) * (1 - STEER.dirtyAir * c.dirty);
    const muR = STEER.rearGrip * (1 - STEER.setupRear * setup);
    let fMax = 2 * A * loadF * muF;
    let rMax = 2 * A * loadR * muR;
    // Friction circle: what the rear spends driving or braking it can't turn with.
    const rLong = drive + brake * (1 - STEER.brakeFront);
    const fLong = brake * STEER.brakeFront;
    const uR = Math.min(0.95, rLong / (2 * nR * STEER.longGrip));
    const uF = Math.min(0.95, fLong / (2 * nF * STEER.longGrip));
    rMax *= Math.sqrt(1 - uR * uR);
    fMax *= Math.sqrt(1 - uF * uF);
    c.frontMax = fMax;

    // Steering.
    let delta = 0;
    if (!spinning) {
      const catchShare = c.ai ? 1 : inp.aim !== undefined ? STEER.aimCatch : 0;
      delta = steerFor(race, c, k, A, catchShare);
    }
    if (!c.ai && inp.aim === undefined && !spinning) {
      // Hands on the wheel: steer is the angle, scaled for speed.
      const assist = ASSIST[race.assist];
      const maxD = STEER.maxSteer * Math.min(1, 25 / Math.max(25, c.v)) + 0.06;
      const vv = Math.max(c.v, 12);
      delta = clamp(
        assist * ((L * k * c.v) / vv + (a * c.r) / vv) + inp.steer * maxD,
        -STEER.maxSteer,
        STEER.maxSteer,
      );
    }

    // Slip angles (left positive): body slip β, yaw rate r turning left.
    const vs = Math.max(v, 6);
    const beta = c.psi - c.th;
    const aF = clamp(delta - beta - (a * c.r) / vs, -1.4, 1.4);
    const aR = clamp(-beta + (b * c.r) / vs, -1.4, 1.4);
    const fy = fMax * 0.5 * tireCurve(aF / STEER.peakFront);
    const ry = rMax * 0.5 * tireCurve(aR / STEER.peakRear);
    c.rearForce = ry;
    c.frontSlide = Math.max(0, Math.abs(aF) / STEER.peakFront - 1);
    c.rearSlide = Math.max(0, Math.abs(aR) / STEER.peakRear - 1);

    // Forces in the body frame (per unit mass), then turned into the travel frame.
    const fxB = ax - fy * Math.sin(delta);
    const fyB = fy * Math.cos(delta) + ry;
    const along = fxB * Math.cos(beta) + fyB * Math.sin(beta);
    const across = -fxB * Math.sin(beta) + fyB * Math.cos(beta);
    c.ax = along;
    c.ay = across;

    c.v = Math.max(0, c.v + (along - offTrack) * h);
    // Yaw: the front's force turns the nose in, the rear's holds the tail.
    const yawAcc = (a * fy * Math.cos(delta) - b * ry) / (STEER.yawInertia * a * b);
    c.r += yawAcc * h;
    if (c.v < 8) c.r *= 1 - Math.min(1, h * 6);

    const kv = k * c.v * Math.cos(c.th);
    c.th += (kv - across / vs) * h;
    c.psi += (kv - c.r) * h;
    c.th = clamp(c.th, -1.3, 1.3);
    c.lat += c.v * Math.sin(c.th) * h;
    c.s += (c.v * Math.cos(c.th) * h) / scale;

    // The wall: the car glances off, straightened along it.
    const wall = race.edge - CAR_WIDTH / 2;
    if (c.lat > wall) {
      const hit = Math.sin(Math.max(0, c.th)) * c.v;
      c.lat = wall;
      c.th = -Math.abs(c.th) * 0.2;
      // The car slaps the wall and straightens along it: body in line with its travel.
      c.psi = c.th;
      c.r = k * c.v;
      c.v *= 1 - Math.min(0.45, hit / 80);
      if (hit > 4) {
        c.damage = Math.min(100, c.damage + (hit - STEER.wallFree) * STEER.wallDamage * c.tough);
        race.events.push({ kind: 'wall', car: c.id, value: hit });
      }
    }
    const inside = -race.edge - 14;
    if (c.lat < inside) {
      c.lat = inside;
      c.th = Math.abs(c.th) * 0.2;
    }
  }

  // A spin: the body is too far round to catch. Ride it out; once slow, the
  // driver gets it pointed back down the track (a game's mercy).
  const betaNow = c.psi - c.th;
  if (!spinning && Math.abs(betaNow) > STEER.spinAt && c.rearSlide > 0.5) {
    c.spin = STEER.spinSeconds;
    c.damage = Math.min(100, c.damage + 4 * c.tough);
    race.events.push({ kind: 'spin', car: c.id });
    callCaution(race);
  }
  if (spinning) {
    // The spin lasts until the car is pointed back down the track: the timer
    // only says when to start pointing it (once slow, or after a while).
    c.spin = Math.max(0.01, c.spin - DT);
    if (c.v < 14 || c.spin <= 0.01) {
      const t = Math.min(1, DT * 2.5);
      c.psi = c.psi - Math.round(c.psi / (2 * Math.PI)) * 2 * Math.PI;
      c.psi += (0 - c.psi) * t;
      c.th += (0 - c.th) * t;
      c.r *= 1 - t;
      if (Math.abs(c.psi) < 0.12) {
        c.spin = 0;
        c.psi = c.th;
        c.r = curveAt(race, c.s, c.lat) * c.v;
      }
    }
  }
  c.slip = c.th - c.psi;
  c.pushing = c.frontSlide * 30;
  c.balance = clamp(c.rearSlide - c.frontSlide, -1, 1);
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
        // Sideways speeds meet: the one leaning on the other shares its push,
        // and both bounce off a little. Each body twists a touch from the hit.
        const va = Math.sin(a.th) * a.v;
        const vb = Math.sin(b.th) * b.v;
        const rub = Math.abs(va - vb);
        if ((va - vb) * dir > 0) {
          const mid = (va + vb) / 2;
          const na = mid - dir * Math.min(2, rub * 0.15);
          const nb = mid + dir * Math.min(2, rub * 0.15);
          a.th = Math.asin(clamp(na / Math.max(a.v, 5), -0.9, 0.9));
          b.th = Math.asin(clamp(nb / Math.max(b.v, 5), -0.9, 0.9));
          a.r += dir * rub * 0.004;
          b.r -= dir * rub * 0.004;
        }
        if (rub > 3) {
          const hurt = Math.max(0, rub - STEER.rubFree) * STEER.rubDamage;
          a.damage = Math.min(100, a.damage + hurt * a.tough);
          b.damage = Math.min(100, b.damage + hurt * b.tough);
          race.events.push({ kind: 'contact', car: a.id, value: rub, other: b.id });
          race.events.push({ kind: 'contact', car: b.id, value: rub, other: a.id });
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
          // Hit on a rear corner and the car ahead is turned: a shove on its
          // low-side corner swings the nose up the track (a bump and run).
          const off = (front.lat - back.lat) / CAR_WIDTH;
          if (Math.abs(off) > 0.2) front.r -= Math.sign(off) * close * Math.abs(off) * 0.035;
          if (close > 4) {
            const hurt = Math.max(0, close - STEER.bumpFree) * STEER.bumpDamage;
            back.damage = Math.min(100, back.damage + hurt * back.tough);
            front.damage = Math.min(100, front.damage + hurt * 0.5 * front.tough);
            race.events.push({ kind: 'contact', car: back.id, value: close, other: front.id });
            race.events.push({ kind: 'contact', car: front.id, value: close, other: back.id });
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
    race.count += DT;
    if (race.count >= COUNTDOWN) {
      race.phase = 'race';
      if (race.cautions === 0) race.clock = 0;
      race.greenTick = race.tick;
      race.events.push({ kind: 'green', car: race.player.id, value: race.cautions });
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
    const wasLoose = c.rearSlide > 0.5;
    const wasPush = c.frontSlide > 0.5;
    drive(race, c);
    if (c.isPlayer && !wasLoose && c.rearSlide > 0.5 && c.spin === 0)
      race.events.push({ kind: 'loose', car: c.id });
    if (c.isPlayer && !wasPush && c.frontSlide > 0.5 && c.spin === 0)
      race.events.push({ kind: 'push', car: c.id });
  }
  contact(race);
  // Laps, counted after contact has moved the cars: each line crossing once.
  for (const c of race.cars) {
    const after = Math.floor(progress(race, c) / race.world.length);
    if (after <= c.lapsDone || after < 0) continue;
    c.lapsDone = after;
    c.lapTicks.push(race.tick);
    if (after >= race.laps && !c.finished) {
      c.finished = race.tick;
      race.events.push({ kind: 'finished', car: c.id, value: finishPlace(race) });
    } else if (!c.finished && after > 0)
      race.events.push({ kind: 'lap', car: c.id, value: after + 1 });
  }
  race.order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finished - b.finished;
    if (a.finished || b.finished) return a.finished ? -1 : 1;
    return progress(race, b) - progress(race, a);
  });
  if (race.player.finished && race.phase === 'race') race.phase = 'done';
  if (race.yellow > 0 && race.phase === 'race') {
    race.yellow -= DT;
    if (race.yellow <= 0) lineUp(race);
  }
}

/** A spin: the yellow comes out, unless the race is nearly run or only just went green. */
function callCaution(race: SteerRace): void {
  if (!race.withCautions || race.yellow > 0 || race.phase !== 'race') return;
  if (race.tick - race.greenTick < CAUTION.quiet * 60) return;
  if (race.cars.some((c) => c.finished)) return;
  const lead = race.order[0];
  if (!lead || race.laps - (lead.lapsDone + 1) < CAUTION.lapsLeft) return;
  race.yellow = CAUTION.hold;
  race.cautions++;
  race.events.push({ kind: 'caution', car: race.player.id, value: race.cautions });
}

/**
 * The restart: the field two by two in running order, rolling to the line, with the
 * leader's lap counted as run. Lapped cars get their laps back (short races: a mercy).
 */
function lineUp(race: SteerRace): void {
  const L = race.world.length;
  const pace = race.feel.top * PACE;
  const lap = (race.order[0]?.lapsDone ?? 0) + 1;
  race.order.forEach((c, i) => {
    c.s = race.track.startLine + lap * L - 16 - Math.floor(i / 2) * 20 - pace * COUNTDOWN;
    c.lat = i % 2 === 0 ? -race.edge * 0.4 : race.edge * 0.4;
    c.th = c.psi = c.r = c.slip = c.frontSlide = c.rearSlide = c.spin = 0;
    c.v = pace;
    c.input = { steer: 0, gas: 0, brake: 0 };
    if (c.ai) {
      c.ai.target = c.lat;
      c.ai.passTime = 0;
      c.ai.passing = undefined;
    }
    // The laps it didn't run, and the one it takes the green on, have no time.
    for (let n = c.lapTicks.length; n <= lap; n++) c.untimed.push(n);
    while (c.lapTicks.length < lap) c.lapTicks.push(race.tick);
    c.lapTicks.length = lap;
    c.lapsDone = lap - 1;
  });
  race.yellow = 0;
  race.count = 0;
  race.phase = 'countdown';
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
    if (c.untimed.includes(i)) continue;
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
