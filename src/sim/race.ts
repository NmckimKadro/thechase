/**
 * The race simulation, ported from prototype/index.html.
 *
 * Pure and deterministic: no DOM, no wall clock, and every random number comes
 * from the race's seeded RNG. The caller advances it with `step` and reads the
 * state; things the UI should announce come out as events, never as text.
 */
import { createRng, nextFloat, type Rng } from './rng';
import { AI_TRACK } from './ai-calibration';
import { aiSetupStep, chiefQuality, setupFactor, setupMatters, type LaneSetup } from './setup';
import {
  distanceToCorner,
  grooveAt,
  inCorner,
  laneOffset,
  PROTOTYPE_OVAL,
  turnProgress,
  turnRadius,
  turnSpeed,
  type Track,
} from './track';
import {
  ACCEL,
  AI,
  BASE_SPEED,
  BRAKE,
  BUMPER_GAP,
  CAUTION,
  CAR_LENGTH,
  COUNTDOWN_SECONDS,
  COUNTDOWN_SPEED,
  DRAFT,
  DRAFT_RANGE,
  SUPER,
  PUSH,
  GRID_FRONT_GAP,
  GRID_ROW_GAP,
  LANE_CHANGE_RATE,
  MPH_AT_BASE,
  PLAYER,
  SIDE_AHEAD,
  SIDE_BEHIND,
  SIM_DT,
  DAMAGE,
  SPIN_SPEED,
  LINE,
  CORNER_FEEL,
  GROOVE,
  SWOOP,
  SETUP,
  TUCK_IN_INSTANT,
  TUCK_IN_RATE,
} from './tuning';

export type Difficulty = 'rookie' | 'pro' | 'legend';
export type Phase = 'countdown' | 'race' | 'finished';
export type Spot = 'clear' | 'car' | 'wall';

/**
 * How an AI driver races. clean: gives room and moves over quickly.
 * aggressive: a bit quicker, passes early, slow to move over. blocker: on Pro
 * and up, moves into your lane when you close in. rookie: uneven pace,
 * wanders lanes, moves over quickly.
 */
export type DriverStyle = 'clean' | 'aggressive' | 'blocker' | 'rookie';
export const DRIVER_STYLES: readonly DriverStyle[] = ['clean', 'aggressive', 'blocker', 'rookie'];

/** An AI driver's traits: a star rating (0.5 to 5, half steps) and a style. */
export interface DriverTraits {
  rating: number;
  style: DriverStyle;
  /** Pace from the team's car (its shops), added to the driver's: `teamCarPace` in career/facilities.ts. */
  car?: number;
}

export interface RaceConfig {
  seed: number;
  difficulty: Difficulty;
  /** Cars in the race, the player included. */
  fieldSize: number;
  laps: number;
  /** The player's grid slot, 0 for pole. The grid is double file. */
  playerSlot: number;
  track?: Track;
  /** Car numbers for the AI cars, in grid order. Missing ones are generated. */
  aiNumbers?: readonly string[];
  /** Traits for the AI cars, in grid order. Missing ones are drawn from the seed. */
  aiTraits?: readonly DriverTraits[];
  playerNumber?: string;
  /** Car numbers of the player's rivals (career): they never move over and they block on Pro and up. */
  rivals?: readonly string[];
  /** The player's car: what the team's facilities give it. Missing is a neutral car. */
  car?: CarSetup;
  /**
   * The AI star rating that runs at neutral pace (3 when missing, as for
   * drawn traits). Rosters
   * whose stars mean the same thing in every series set it, so a 4-star
   * driver is fast wherever it races.
   */
  starPar?: number;
  /** Pace per star away from `starPar` (AI.pacePerStar when missing). */
  starPace?: number;
  /** The player's car setup (SETUP): balanced when missing. Not on superspeedways. */
  setup?: LaneSetup;
}

/**
 * Multipliers on the player's car, from the team's facilities (see
 * `src/career/facilities.ts`). 1 is a neutral car, which quick races use.
 */
export interface CarSetup {
  /** Top speed on Gas (engine shop). */
  speed: number;
  /** Draft bonus (chassis shop). */
  draft: number;
  /** Damage taken (body shop, racecraft): under 1 takes less. */
  damage: number;
  /** Corner speed limit (the driver's rating for the track type). */
  grip: number;
  /** Launch timing windows at the start and restarts (restarts rating). */
  launch: number;
}

export const NEUTRAL_CAR: CarSetup = {
  speed: 1,
  draft: 1,
  damage: 1,
  grip: 1,
  launch: 1,
};

/** Two setups together (the team's car and the driver), multiplied. */
export function combineSetups(a: CarSetup, b: CarSetup): CarSetup {
  return {
    speed: a.speed * b.speed,
    draft: a.draft * b.draft,
    damage: a.damage * b.damage,
    grip: a.grip * b.grip,
    launch: a.launch * b.launch,
  };
}

export interface Car {
  id: number;
  num: string;
  isPlayer: boolean;
  /** Distance along the centerline. Keeps increasing; laps = (s - startLine) / length. */
  s: number;
  /** Current lane, fractional while changing lanes. */
  lane: number;
  /** Target lane. */
  laneTarget: number;
  /** Speed in track units per second. */
  v: number;
  /** In the draft of the car ahead this step (draft at least DRAFT.on). */
  drafting: boolean;
  /** How strong the draft is this step, 0 to 1: it fades with the gap to the car ahead. */
  draft?: number;
  /** Seconds left of the post-contact wobble. */
  spin: number;
  // AI only.
  pace: number;
  preferredLane: number;
  /** Seconds until the AI may change lanes again. */
  cooldown: number;
  /** Seconds the player has been pressuring its bumper. */
  pressure: number;
  /** Seconds left of the bump-draft boost from being pushed. */
  bumped: number;
  /**
   * Superspeedways: how many cars are pushing this one nose to tail (0 alone,
   * 1 with one car on its bumper, and so on down the line).
   */
  line?: number;
  /** The car pushing this one, or -1. */
  pusher?: number;
  /** Superspeedways: the front car of the line this car pushes in (its own id when it leads one or runs alone). */
  head?: number;
  /** Superspeedways: a car in the next lane has its nose at this car's rear quarter, taking its air. */
  sideDrafted?: boolean;
  /** Star rating, 0.5 to 5 (the player's is 3 until career ratings exist). */
  rating: number;
  /** Legend: seconds left of a grudge against the player after contact. */
  grudge: number;
  /** A career rival: holds a grudge all race. */
  rival?: boolean;
  /** AI: its setup step, -2 (low) to 2 (high), from its grid spot (`aiSetupStep`); missing is balanced. */
  setup?: number;
  /**
   * AI with equal cars (AI.equal): how cleanly it drives, 0 to 1, from its
   * stars and the difficulty: its share of a full swoop and of the straight
   * groove. Missing on older saves (they use the old pace model's tables).
   */
  skill?: number;
  /** Equal-car AI: a slower car just ahead in its lane, so no swoop this tick. */
  boxed?: boolean;
  style: DriverStyle;
}

export interface PlayerState {
  /** Seconds left of the launch boost. */
  boost: number;
  /** Pushing on the bumper of the car ahead this step. */
  bumping: boolean;
  /** Aero damage from contact, 0 to 100. Builds over the race; repaired after it. */
  damage: number;
  /** Out of the race (Legend only, from heavy damage). */
  out: boolean;
}

export type RaceEvent =
  | { type: 'countdown'; n: number }
  /** Green flag: the start, or a restart after a caution. */
  | { type: 'green'; restart?: boolean }
  /** Yellow flag. `carId` is the car that spun. */
  | { type: 'caution'; carId: number }
  | { type: 'launch'; result: 'perfect' | 'early' | 'good' }
  | { type: 'blocked'; dir: -1 | 1; reason: 'wall' | 'car' }
  /**
   * rub: you changed lanes into a car and rubbed doors. side: you slid up into
   * a car. bump: you hit the car ahead hard. dump: so hard it spun. dumped: a
   * car hit you.
   */
  | { type: 'contact'; otherId: number; kind: 'rub' | 'side' | 'bump' | 'dump' | 'dumped' }
  | { type: 'spin'; carId: number }
  | { type: 'damage'; level: number }
  | { type: 'moved-over'; carId: number }
  /** Too much speed for the corner: the car is scrubbing. */
  | { type: 'loose' }
  /** Still too fast: the car slid up a lane. */
  | { type: 'slid-up' }
  | { type: 'wall' }
  /** Legend: a car you hit will race you harder for a while. */
  | { type: 'grudge'; carId: number }
  /** An AI car moved into your lane to keep you behind. */
  | { type: 'block'; carId: number }
  | { type: 'lap'; lap: number; lapsToGo: number }
  | { type: 'finished'; position: number; out: boolean };

export interface RaceState {
  config: Readonly<
    Required<
      Omit<
        RaceConfig,
        'aiNumbers' | 'aiTraits' | 'car' | 'rivals' | 'starPar' | 'starPace' | 'setup'
      >
    >
  > & {
    readonly car?: CarSetup;
    readonly rivals?: readonly string[];
    readonly setup?: LaneSetup;
  };
  track: Track;
  rng: Rng;
  /**
   * A second random stream for AI personality choices, so they don't shift
   * the prototype's draws on the main one.
   */
  aiRng: Rng;
  phase: Phase;
  /** Seconds since the countdown started. */
  clock: number;
  cars: Car[];
  /** Index of the player's car in `cars`. */
  playerIndex: number;
  player: PlayerState;
  push: boolean;
  /** Brake held: the car slows so you can drop back out of a box. Beats Push. */
  brake: boolean;
  /**
   * Seconds Brake has been held, 0 when it's up. The brake builds up: for
   * PLAYER.liftSeconds it only lifts, then it ramps to full over
   * PLAYER.rampSeconds, so a tap scrubs a little and a hold brakes hard.
   */
  brakeTime: number;
  /**
   * Seconds the player's car has been loose (into a corner too fast for its
   * lane), 0 when it isn't. While loose it scrubs speed, and after
   * LINE.slideSeconds it slides up a lane.
   */
  loose: number;
  /**
   * The slide was caught: Brake went down within the difficulty's catch window
   * after the car went loose, so it only scrubs to LINE.catchFloor of the limit.
   * Missing in races saved before it existed (read as false).
   */
  looseCaught?: boolean;
  /** How far over the limit the car went loose, as a share of the limit (scrubs further). */
  looseOver?: number;
  /**
   * Speed you braked down to for the turn ahead or the one you're in: until
   * the turn ends it only climbs at CORNER_FEEL.cornerGain, so an early brake
   * costs time. 0 when there's none. Being held up by traffic doesn't set it.
   * Missing in races saved before it existed (read as 0).
   */
  cornerCap?: number;
  /**
   * The swoop into the turn ahead or the one you're in (SWOOP in tuning.ts):
   * `dive` is the lanes dropped in the entry window, weighted by timing;
   * `rise` the lanes climbed on the way out; `t` seconds since the turn
   * started (negative before it). Missing in races saved before it existed.
   */
  swoop?: { dive: number; rise: number; t: number };
  /** Clock time Push was last pressed. */
  pressedAt: number;
  launched: boolean;
  lastCountdown: number;
  lap: number;
  finishLine: number;
  stats: RaceStats;
  /** Clock time of the latest green flag (the start or a restart). */
  greenAt: number;
  /** Clock time of the last caution's restart, or the start. */
  lastGreen: number;
  /** The caution in progress, or null under green. */
  caution: Caution | null;
  /** A third random stream for incidents, so cautions don't shift the other draws. */
  incidentRng: Rng;
  /** Events since the caller last drained them. */
  events: RaceEvent[];
  /** Ticks stepped since the race was created. */
  tick: number;
  /** Every player input, in order, with the tick it came in on (see `replayRace`). */
  inputs: InputRecord[];
  /** The config the race was created with, so it can be replayed. */
  setup: RaceConfig;
}

/**
 * One player input: [tick, kind, value]. Kinds: 0 Gas (1 down, 0 up), 1 Brake
 * (same), 2 lane change (-1 or 1), 3 start line pick, 4 restart line pick
 * (0 inside, 1 outside). With the race's setup it replays the race exactly.
 */
export type InputRecord = [tick: number, kind: 0 | 1 | 2 | 3 | 4, value: number];

/** The player's race, for the results screen. */
export interface RaceStats {
  contacts: number;
  cautions: number;
  /** Laps the player led at the line. */
  lapsLed: number;
  /** Ids of every car that was leading when the player crossed the line. */
  leaders: number[];
  /** Spots the player gained under green (lost spots don't take them away). */
  passes: number;
  /** The player's fastest lap in seconds, or 0 before a full lap. */
  bestLap: number;
  /** The player's last timed lap in seconds, or 0 before one. */
  lastLap: number;
  /** Which lap `lastLap` was (laps completed at that line), or 0. Laps under caution aren't timed. */
  lastLapNo: number;
  /** Clock time the player last crossed the start/finish line, or -1. */
  lineAt: number;
  /** Line crossings so far (the first is the start). */
  crossings: number;
  /** The player's position last tick, for counting passes. */
  lastPosition: number;
  /** Ids of cars the player made contact with, once per contact. */
  hits: number[];
  /** Ids of cars the player hit hard enough to spin. */
  wrecked: number[];
  /** Seconds the player spent in the draft under green. */
  draftSeconds: number;
  /** Spots gained in the first seconds after each restart (net, never below 0). */
  restartGains: number;
  /** The player's position at the last restart until it's scored, or -1. */
  restartFrom: number;
  /** The fastest green lap by any other car, or 0 (the Skill rating's pace yardstick). */
  fieldBest?: number;
  /** Other cars' line crossings, by car id: [crossings, clock at the last one or -1]. */
  fieldLines?: Record<number, [number, number]>;
}

/** Restart gains are counted this many seconds after the green. */
const RESTART_WINDOW = 10;

/**
 * A caution: the laps under yellow are skipped, and the field is lined up for
 * a restart like the start of the race: odd spots inside, even spots outside,
 * a countdown, then green.
 */
export interface Caution {
  /** Car ids in line, leader first: the running order when the yellow came out. */
  order: number[];
  /** Race clock when the green flag drops. */
  greenAt: number;
  /** The last countdown number called. */
  lastCountdown: number;
}

const PROTOTYPE_AI_NUMBERS = ['3', '24', '9', '11', '48', '2', '5', '17', '21'];

/** Car numbers for the AI field: the given ones, then the prototype's, then the lowest free. */
function aiNumbers(count: number, given: readonly string[] = [], playerNumber: string): string[] {
  const out: string[] = [];
  const used = new Set([playerNumber]);
  const take = (n: string) => {
    if (out.length < count && !used.has(n)) {
      out.push(n);
      used.add(n);
    }
  };
  given.forEach(take);
  PROTOTYPE_AI_NUMBERS.forEach(take);
  for (let n = 1; out.length < count; n++) take(String(n));
  return out;
}

export function createRace(config: RaceConfig): RaceState {
  const track = config.track ?? PROTOTYPE_OVAL;
  if (config.fieldSize < 1) throw new Error('fieldSize must be at least 1');
  if (config.laps < 1) throw new Error('laps must be at least 1');
  if (config.playerSlot < 0 || config.playerSlot >= config.fieldSize) {
    throw new Error('playerSlot must be inside the field');
  }
  const rng = createRng(config.seed);
  const pro = config.difficulty !== 'rookie';
  const playerNumber = config.playerNumber ?? '88';
  const numbers = aiNumbers(config.fieldSize - 1, config.aiNumbers, playerNumber);
  const traitRng = createRng((config.seed ^ 0x5bd1e995) >>> 0);
  const cars: Car[] = [];
  let ai = 0;
  for (let i = 0; i < config.fieldSize; i++) {
    const row = i >> 1;
    const lane = i % 2;
    const isPlayer = i === config.playerSlot;
    // Random draws stay in the prototype's order: cooldown, then pace and lane for AI cars.
    const cooldown = 1 + nextFloat(rng);
    const car: Car = {
      id: i,
      num: isPlayer ? playerNumber : (numbers[ai] ?? '?'),
      isPlayer,
      s: track.startLine - GRID_FRONT_GAP - row * GRID_ROW_GAP,
      lane,
      laneTarget: lane,
      v: COUNTDOWN_SPEED,
      drafting: false,
      spin: 0,
      pace: 1,
      preferredLane: lane,
      cooldown,
      pressure: 0,
      bumped: 0,
      line: 0,
      pusher: -1,
      rating: 3,
      style: 'clean',
      grudge: 0,
      // Every car gets the same fields in the same order (one hidden class
      // keeps the per-tick loops fast).
      setup: 0,
      skill: 0,
      boxed: false,
    };
    if (!isPlayer) {
      const traits = config.aiTraits?.[ai] ?? randomTraits(traitRng);
      ai++;
      car.rating = clamp(traits.rating, 0.5, 5);
      car.style = traits.style;
      const r = nextFloat(rng);
      const equal = AI.equal[config.difficulty];
      if (equal) {
        // Equal cars: the same full-gas speed as yours, times its team's car.
        // The driver shows in the corners (its swoop) and the straight groove.
        car.pace = PLAYER.push * (1 + (traits.car ?? 0));
        car.skill = aiSkill(car.rating, equal);
      } else {
        car.pace =
          config.difficulty === 'legend'
            ? AI.legendPaceMin + r * AI.legendPaceSpread
            : pro
              ? AI.proPaceMin + r * AI.proPaceSpread
              : AI.rookiePaceMin + r * AI.rookiePaceSpread;
        car.pace += (config.starPace ?? AI.pacePerStar) * (car.rating - (config.starPar ?? 3));
        if (car.style === 'aggressive') car.pace += AI.aggressivePace;
        car.pace += traits.car ?? 0;
      }
      car.preferredLane = nextFloat(rng) < 0.5 ? 0 : 1;
      // Set up for a side of the track, it runs that side.
      car.setup = aiSetupStep(track, i, config.fieldSize);
      if (car.setup !== 0) car.preferredLane = setupLane(track, car.setup);
      else if (equal && ownLane(track)) car.preferredLane = mainGroove(track) ?? car.preferredLane;
    }
    cars.push(car);
  }
  for (const car of cars) {
    if (!car.isPlayer && config.rivals?.includes(car.num)) {
      car.rival = true;
      car.pace += AI.rivalPace;
    }
  }
  return {
    config: {
      seed: config.seed,
      difficulty: config.difficulty,
      fieldSize: config.fieldSize,
      laps: config.laps,
      playerSlot: config.playerSlot,
      track,
      playerNumber,
      ...(config.car ? { car: config.car } : {}),
      ...(config.rivals ? { rivals: config.rivals } : {}),
      ...(config.setup && setupMatters(track) ? { setup: config.setup } : {}),
    },
    track,
    rng,
    aiRng: createRng((config.seed ^ 0x2545f491) >>> 0),
    phase: 'countdown',
    clock: 0,
    cars,
    playerIndex: config.playerSlot,
    player: { boost: 0, bumping: false, damage: 0, out: false },
    push: false,
    brake: false,
    brakeTime: 0,
    loose: 0,
    pressedAt: -9,
    launched: false,
    lastCountdown: 0,
    lap: 1,
    finishLine: track.startLine + config.laps * track.length,
    stats: {
      contacts: 0,
      cautions: 0,
      lapsLed: 0,
      leaders: [],
      passes: 0,
      bestLap: 0,
      lastLap: 0,
      lastLapNo: 0,
      lineAt: -1,
      crossings: 0,
      lastPosition: config.playerSlot + 1,
      hits: [],
      wrecked: [],
      draftSeconds: 0,
      restartGains: 0,
      restartFrom: -1,
      fieldBest: 0,
      fieldLines: {},
    },
    events: [],
    greenAt: COUNTDOWN_SECONDS,
    lastGreen: COUNTDOWN_SECONDS,
    caution: null,
    incidentRng: createRng((config.seed ^ 0x3c6ef372) >>> 0),
    tick: 0,
    inputs: [],
    setup: { ...config, track },
  };
}

/** Traits for an AI car with none given: mostly 2.5 to 3.5 stars, a mix of styles. */
function randomTraits(rng: Rng): DriverTraits {
  const bell = nextFloat(rng) + nextFloat(rng) - 1; // -1..1, peaked at 0
  const rating = Math.round((3 + bell * 2) * 2) / 2;
  const r = nextFloat(rng);
  let acc = 0;
  let style: DriverStyle = 'clean';
  for (const st of DRIVER_STYLES) {
    acc += AI.styleMix[st];
    if (r < acc) {
      style = st;
      break;
    }
  }
  return { rating, style };
}

/**
 * How far `to` is ahead of `from` on the track, between minus and plus half a
 * lap. Positions keep counting up, so a car being lapped is a whole lap
 * "behind" in raw distance but right in front of you on the track.
 */
export function trackGap(race: RaceState, from: Car, to: Car): number {
  const L = race.track.length;
  const d = to.s - from.s;
  return d - L * Math.round(d / L);
}

/** True when `a` is at least most of a lap ahead of `b` (it's lapping it). */
function isLapping(race: RaceState, a: Car, b: Car): boolean {
  return a.s - b.s > race.track.length / 2;
}

export function playerCar(race: RaceState): Car {
  const car = race.cars[race.playerIndex];
  if (!car) throw new Error('race has no player car');
  return car;
}

/** Hand the pending events to the caller and clear them. */
export function drainEvents(race: RaceState): RaceEvent[] {
  const events = race.events;
  race.events = [];
  return events;
}

// ---------------------------------------------------------------------------
// Queries

/** The nearest car ahead in the same lane, and the gap to it. */
/**
 * How strong the draft is `gap` (center to center) behind the car ahead, 0 to
 * 1: full up close, fading to nothing. Superspeedways reach further.
 */
export function draftStrength(race: RaceState, gap: number): number {
  const ss = race.track.push > 0;
  const full = ss ? DRAFT.superFull : DRAFT.full;
  const reach = ss ? DRAFT.superReach : DRAFT.reach;
  return clamp((reach - gap) / (reach - full), 0, 1);
}

/**
 * Bump drafting: which car is pushing which, and how long each line is behind
 * each car. A car pushes when it's on the gas within PUSH.range of the bumper
 * ahead (the player only while holding Gas and off the brake).
 */
function findLines(race: RaceState): void {
  const byId = new Map<number, Car>();
  for (const c of race.cars) {
    c.pusher = -1;
    c.line = 0;
    byId.set(c.id, c);
  }
  for (const c of race.cars) {
    if (c.spin > 0) continue;
    if (c.isPlayer && (!race.push || race.brake)) continue;
    const [ahead, gap] = carAhead(race, c);
    if (ahead && gap < BUMPER_GAP + PUSH.range) {
      // Two cars can't both push the same car: the closer one does.
      const current =
        ahead.pusher !== undefined && ahead.pusher >= 0 ? byId.get(ahead.pusher) : undefined;
      if (!current || trackGap(race, current, ahead) > gap) ahead.pusher = c.id;
    }
  }
  // Side draft: a car alongside your rear quarter in the next lane slows you.
  for (const c of race.cars) {
    c.sideDrafted = race.cars.some((o) => {
      const lanes = Math.abs(o.lane - c.lane);
      if (o === c || lanes < 0.6 || lanes > 1.4) return false;
      const d = trackGap(race, o, c);
      return d > 0 && d < CAR_LENGTH;
    });
  }
  // Who each car pushes, then the front of each line.
  const pushes = new Map<number, Car>();
  for (const c of race.cars) if (c.pusher !== undefined && c.pusher >= 0) pushes.set(c.pusher, c);
  for (const c of race.cars) {
    let h = c;
    for (let i = 0; i < race.cars.length; i++) {
      const next = pushes.get(h.id);
      if (!next || next === c) break;
      h = next;
    }
    c.head = h.id;
  }
  const max = PUSH.line.length - 1;
  for (const c of race.cars) {
    let n = 0;
    let p = c.pusher ?? -1;
    while (p >= 0 && n < max) {
      n++;
      p = byId.get(p)?.pusher ?? -1;
    }
    c.line = n;
  }
}

/**
 * An AI car's speed on the gas, × BASE. Under a superspeedway's top speed cap
 * everyone is close to flat out, so pace only spreads the field by
 * AI.packSpread of its usual amount; the draft and the push decide it.
 */
function aiFlatOut(race: RaceState, c: Car): number {
  const cap = race.track.topSpeed;
  const pace = Math.min(c.pace, cap);
  if (race.track.push <= 0) return pace;
  // Each line ebbs and surges a little over most of a minute (a run off the
  // air), so lines get their turns. A line surges together, with its front car;
  // bigger packs surge more.
  const size = Math.min(1, race.cars.length / PUSH.surgeField);
  const surge = PUSH.surge * size * Math.sin(race.clock * PUSH.surgeRate + (c.head ?? c.id) * 2.4);
  return cap - (cap - pace) * AI.packSpread + surge;
}

/**
 * A neighboring lane with a line in it just ahead of `c` that `c` can tuck in
 * behind, or null.
 */
function lineAlongside(race: RaceState, c: Car): number | null {
  for (const lane of [c.laneTarget - 1, c.laneTarget + 1]) {
    if (!validLane(race, lane) || !laneClearFor(race, lane, c)) continue;
    let tail: Car | null = null;
    let tailGap = 1e9;
    for (const o of race.cars) {
      if (o === c || Math.abs(o.lane - lane) >= 0.6) continue;
      const d = trackGap(race, c, o);
      if (d > 0 && d < tailGap) {
        tailGap = d;
        tail = o;
      }
    }
    // The tail is pushing somebody: it's a line, not a straggler.
    const t = tail;
    if (t && tailGap < DRAFT_RANGE && race.cars.some((o) => o.pusher === t.id)) return lane;
  }
  return null;
}

/**
 * A lane next to `c` with a line just behind it, at least as long as the one
 * pushing `c`, that `c` has cleared and can move in front of, or null.
 */
function lineToTake(race: RaceState, c: Car): number | null {
  for (const lane of [c.laneTarget - 1, c.laneTarget + 1]) {
    if (!validLane(race, lane)) continue;
    let behind: Car | null = null;
    let behindGap = 1e9;
    let room = true;
    for (const o of race.cars) {
      if (o === c || !inLane(o, lane)) continue;
      const d = trackGap(race, c, o);
      if (d > -(BUMPER_GAP + PUSH.clearBy) && d < CAR_LENGTH + 30) room = false;
      if (d < 0 && -d < behindGap) {
        behindGap = -d;
        behind = o;
      }
    }
    if (!room || !behind) continue;
    if (
      behindGap < BUMPER_GAP + PUSH.clearBy + PUSH.range + 8 &&
      (behind.line ?? 0) >= (c.line ?? 0)
    )
      return lane;
  }
  return null;
}

/** Superspeedways: high banking makes the lanes nearly equal, so lines can pass on the outside. */
function laneShortcut(race: RaceState): number {
  return race.track.push > 0 ? PUSH.laneShortcut : 1;
}

/** The bump-draft multiplier for a car, from how many cars push it (less when side-drafted). */
function pushFor(race: RaceState, c: Car): number {
  const n = Math.min(c.line ?? 0, PUSH.line.length - 1);
  const side = c.sideDrafted ? 1 - PUSH.sideDraft * race.track.push : 1;
  return (1 + (PUSH.line[n] ?? 0) * race.track.push) * side;
}

/** Pushing a car or being pushed (superspeedways): lines stay together. */
function inALine(race: RaceState, c: Car): boolean {
  return (c.line ?? 0) > 0 || race.cars.some((o) => o.pusher === c.id);
}

/** The cars pushing `c` follow it into `lane`, so the line stays together. */
function pullPushers(race: RaceState, c: Car, lane: number): void {
  let lead = c;
  for (let i = 0; i < PUSH.followers; i++) {
    // The next car back in the old lane, pushing or close enough to draft up.
    let p: Car | undefined;
    let best = BUMPER_GAP + PUSH.followGap;
    for (const o of race.cars) {
      if (o === lead || Math.abs(o.lane - lead.lane) >= 0.6) continue;
      const d = trackGap(race, o, lead);
      if (d > 0 && d < best) {
        best = d;
        p = o;
      }
    }
    if (!p || p.isPlayer || p.grudge > 0 || p.rival || !laneClearFor(race, lane, p, lead)) return;
    p.laneTarget = lane;
    p.cooldown = PUSH.stayTogether;
    lead = p;
  }
}

export function carAhead(race: RaceState, c: Car): [Car | null, number] {
  let ahead: Car | null = null;
  let gap = 1e9;
  for (const o of race.cars) {
    if (o === c || Math.abs(o.lane - c.lane) >= 0.6) continue;
    const d = trackGap(race, c, o);
    if (d > 0 && d < gap) {
      gap = d;
      ahead = o;
    }
  }
  return [ahead, gap];
}

function inLane(o: Car, lane: number): boolean {
  return Math.abs(o.lane - lane) < 0.9 || o.laneTarget === lane;
}

/** A car door to door with the player in `lane`, if any. */
export function sideCar(race: RaceState, lane: number): Car | undefined {
  const p = playerCar(race);
  return race.cars.find((o) => {
    if (o === p || !inLane(o, lane)) return false;
    const d = trackGap(race, p, o);
    return d > -SIDE_BEHIND && d < SIDE_AHEAD;
  });
}

function laneClearFor(race: RaceState, lane: number, c: Car, ignore?: Car): boolean {
  return !race.cars.some((o) => {
    if (o === c || o === ignore || !inLane(o, lane)) return false;
    const d = trackGap(race, c, o);
    return d > -(o.isPlayer ? 30 : 18) && d < CAR_LENGTH + 6;
  });
}

function validLane(race: RaceState, lane: number): boolean {
  return lane >= 0 && lane <= race.track.lanes - 1;
}

/** Race position of a car, 1 for the leader. */
export function position(race: RaceState, c: Car): number {
  let ahead = 0;
  // Side by side (on the grid), the car with the better starting spot is ahead.
  for (const o of race.cars) if (o !== c && (o.s > c.s || (o.s === c.s && o.id < c.id))) ahead++;
  return 1 + ahead;
}

/** Cars in running order, leader first. */
export function runningOrder(race: RaceState): Car[] {
  return [...race.cars].sort((a, b) => b.s - a.s || a.id - b.id);
}

/** The spotter's call for the lane `dir` from the player's target lane. */
export function spotter(race: RaceState, dir: -1 | 1): Spot {
  const lane = playerCar(race).laneTarget + dir;
  if (!validLane(race, lane)) return 'wall';
  return sideCar(race, lane) ? 'car' : 'clear';
}

/** The player's current lap, from 1 to the race's lap count. */
export function currentLap(race: RaceState): number {
  const p = playerCar(race);
  const lap = Math.floor((p.s - race.track.startLine) / race.track.length) + 1;
  return clamp(lap, 1, race.config.laps);
}

/** Speed in mph for the HUD. `track.mph` is the class's speed at its base speed. */
export function toMph(v: number, track?: Track): number {
  return (v / baseSpeed(track)) * (track?.mph ?? MPH_AT_BASE);
}

/** Base speed for the track's car class: BASE_SPEED × its power. */
export function baseSpeed(track?: Track): number {
  return BASE_SPEED * (track?.power ?? 1);
}

/** How far over the corner limit (units/s) the player can enter before going loose. */
export function looseMargin(track?: Track, difficulty: Difficulty = 'pro'): number {
  return CORNER_FEEL[difficulty].margin * (track?.handling ?? 1);
}

// ---------------------------------------------------------------------------
// Player input

function record(race: RaceState, kind: InputRecord[1], value: number): void {
  if (race.phase !== 'finished') race.inputs.push([race.tick, kind, value]);
}

/** Apply one recorded input, as the player did. */
export function applyInput(race: RaceState, [, kind, value]: InputRecord): void {
  if (kind === 0) setPush(race, value === 1);
  else if (kind === 1) setBrake(race, value === 1);
  else if (kind === 2) shiftLane(race, value < 0 ? -1 : 1);
  // 3 and 4 were the inside/outside line choices, since removed.
}

/**
 * Run a race again from its setup and input log. Same seed, same inputs on the
 * same ticks: the same race, tick for tick. Stops at the finish or `maxTicks`.
 */
export function replayRace(
  setup: RaceConfig,
  inputs: readonly InputRecord[],
  maxTicks = 60 * 60 * 30,
): RaceState {
  const race = createRace(setup);
  let next = 0;
  while (race.phase !== 'finished' && race.tick < maxTicks) {
    for (let input = inputs[next]; input && input[0] <= race.tick; input = inputs[++next]) {
      applyInput(race, input);
    }
    step(race);
    race.events = [];
  }
  return race;
}

/** Move the player one lane down (-1) or up (+1). */
export function shiftLane(race: RaceState, dir: -1 | 1): void {
  record(race, 2, dir);
  const p = playerCar(race);
  // Lined up for the start or a restart, the car holds its spot in line.
  if (race.phase !== 'race' || race.caution || p.spin > 0) return;
  const lane = p.laneTarget + dir;
  if (!validLane(race, lane)) {
    race.events.push({ type: 'blocked', dir, reason: 'wall' });
    return;
  }
  const other = sideCar(race, lane);
  if (other) {
    if (race.config.difficulty === 'rookie') {
      race.events.push({ type: 'blocked', dir, reason: 'car' });
      return;
    }
    // Rubbing doors: you stay in your lane and both cars scrub a little.
    p.v *= DAMAGE.rubSpeed;
    other.v *= DAMAGE.rubOtherSpeed;
    race.stats.contacts++;
    race.stats.hits.push(other.id);
    race.events.push({ type: 'contact', otherId: other.id, kind: 'rub' });
    holdGrudge(race, other);
    addDamage(race, DAMAGE.side);
    return;
  }
  p.laneTarget = lane;
  // Superspeedways: the cars pushing you go with you.
  if (race.track.push > 0) pullPushers(race, p, lane);
}

/**
 * How much a turn's groove raises a car's corner limit. In the groove a lane
 * carries the bottom lane's speed for its distance (when that is more), plus
 * `GROOVE.bonus`; the other lanes don't change. The AI knows every track and
 * gets the bonus in any lane (in traffic it can't always hold the groove), so
 * a driver who misses the groove loses time to the field.
 */
export function grooveGain(race: RaceState, c: Car): number {
  const groove = grooveAt(race.track, c.s);
  if (!groove) return 1;
  if (!c.isPlayer) return 1 + GROOVE.bonus + GROOVE.aiExtra[race.config.difficulty];
  const fit = Math.max(0, ...groove.map((L) => 1 - Math.abs(c.lane - L)));
  if (fit === 0) return 1;
  const up = c.lane / Math.max(1, race.track.lanes - 1);
  const core = LINE.cornerLimit * race.track.corner * turnSpeed(race.track, c.s);
  const plain = core + LINE.spread * race.track.laneSpread * up;
  const geo = (l: number) =>
    1 -
    (LINE.shortcut * laneShortcut(race) * laneOffset(race.track, l)) / turnRadius(race.track, c.s);
  const even = (core * geo(0)) / geo(c.lane);
  return (Math.max(plain, plain + (even - plain) * fit) / plain) * (1 + GROOVE.bonus * fit);
}

/**
 * The most speed a car can carry through a corner on its current line. Higher
 * lines carry more; better AI drivers carry a little more.
 */
export function cornerLimit(race: RaceState, c: Car): number {
  const skill = c.isPlayer ? 0 : LINE.cornerPerStar * (c.rating - 3);
  const up = c.lane / Math.max(1, race.track.lanes - 1);
  const turn = turnSpeed(race.track, c.s);
  const limit =
    baseSpeed(race.track) *
    (LINE.cornerLimit * race.track.corner * turn +
      LINE.spread * race.track.laneSpread * up +
      skill) *
    grooveGain(race, c);
  if (c.isPlayer) return limit * (race.config.car ?? NEUTRAL_CAR).grip;
  // Rookie AI drivers don't carry quite as much speed through the corners.
  const rookie = race.config.difficulty === 'rookie' ? AI.rookieCorner : 1;
  return limit * race.track.aiCorner * rookie;
}

/** The player's flat-out speed without the draft (what the swoop's arc reaches for). */
function playerFlatOut(race: RaceState): number {
  const car = race.config.car ?? NEUTRAL_CAR;
  return baseSpeed(race.track) * Math.min(PLAYER.push * car.speed, race.track.topSpeed);
}

/** True when the top lane is a groove lane through the turn at `s` (ride the wall). */
function wallGroove(track: Track, s: number): boolean {
  return grooveAt(track, s)?.includes(track.lanes - 1) ?? false;
}

/**
 * How much of the swoop's arc the player carries right now, 0 to 1 (SWOOP):
 * the dive into the turn, fading through the exit unless the car drifts up,
 * or the whole arc riding the wall where the wall is the groove.
 */
export function swoopShare(race: RaceState, c: Car = playerCar(race)): number {
  if (race.track.push > 0 || !inCorner(race.track, c.s)) return 0;
  if (wallGroove(race.track, c.s) && c.lane >= race.track.lanes - 1.5) return 1;
  const sw = race.swoop;
  if (!sw) return 0;
  const q = Math.min(1, sw.dive);
  const f = turnProgress(race.track, c.s);
  if (f <= SWOOP.exitFrom) return q;
  const fade = 1 - (f - SWOOP.exitFrom) / (1 - SWOOP.exitFrom);
  return Math.max(q * fade, Math.min(1, sw.rise));
}

/**
 * The most speed a car can carry through the turn it's in: its lane's corner
 * limit (`cornerLimit`), raised by the swoop. A full arc lifts every lane by
 * what brings the turn's groove lane (the bottom when there's none) to the
 * car's flat-out speed, so the groove stays the fast lane. The player gets the
 * share `swoopShare` gives (or `share`, to ask what a full dive would give);
 * AI cars get `SWOOP.aiArc` of their own lane's gap in any lane.
 */
export function turnLimit(race: RaceState, c: Car, share?: number): number {
  const limit = cornerLimit(race, c);
  const f = carSetupFactor(race, c);
  const reach = swoopReach(race.track);
  if (reach <= 0) return limit * f;
  if (c.isPlayer) {
    const q = share ?? swoopShare(race, c);
    if (q <= 0) return limit * f;
    const lane = grooveAt(race.track, c.s)?.[0] ?? 0;
    const ref = lane === c.lane ? limit : cornerLimit(race, { ...c, lane });
    return (limit + q * reach * Math.max(0, playerFlatOut(race) - ref)) * f;
  }
  if (c.skill) return equalLimit(race, c) * f;
  return (limit + aiArc(race, c)) * f;
}

/**
 * An equal-car AI driver's turn speed (AI.equal): the same sum as yours
 * (`turnLimit`) as if it ran the turn's groove, in its own car: the lane's
 * limit plus its skill's share of a full swoop. It gets that in whatever
 * lane it runs (chasing the groove lane by lane had it hopping lanes all
 * race). × the track's calibration (`AI_TRACK` in ai-calibration.ts: a
 * perfect AI laps a lone track as fast as the bot's clean swoop), less
 * `trim` and `perStar` (a person can't drive the ideal line every lap;
 * lesser drivers lose a little more).
 */
function equalLimit(race: RaceState, c: Car): number {
  // Your car's grip is taken back out: its own car is in its pace.
  const grip = (race.config.car ?? NEUTRAL_CAR).grip;
  const groove = grooveAt(race.track, c.s);
  const lane = ownLane(race.track) ? c.lane : groove ? nearest(groove, c.lane) : c.lane;
  const limit = cornerLimit(race, { ...c, isPlayer: true, lane }) / grip;
  const first = groove?.[0] ?? 0;
  const ref =
    first === lane ? limit : cornerLimit(race, { ...c, isPlayer: true, lane: first }) / grip;
  const reach = swoopReach(race.track);
  const flat = baseSpeed(race.track) * Math.min(c.pace, race.track.topSpeed);
  const t = AI.equal[race.config.difficulty] ?? { trim: 0, perStar: 0 };
  const trim = 1 - t.trim - t.perStar * (5 - c.rating);
  const calib = AI_TRACK[race.track.id] ?? 1;
  const share = c.boxed ? 0 : (c.skill ?? 0);
  return (limit + share * reach * Math.max(0, flat - ref)) * calib * trim;
}

/**
 * Equal-car AI takes its turn speed from its own lane (as yours) where the
 * groove is the same lane in every turn that has one, and runs that lane.
 * Where it changes turn to turn it gets the nearest groove lane's speed in
 * any lane: a car in one lane would be slow through half the lap, and
 * changing lanes for every turn had it hopping all race.
 */
function ownLane(track: Track): boolean {
  if (!AI.equalOwnLane) return false;
  const firsts = new Set<number>();
  for (const g of track.grooves ?? []) if (g && g.length < track.lanes) firsts.add(g[0] ?? 0);
  return firsts.size <= 1;
}

/** The lane most turns' grooves start from, or null with no grooves or all lanes even. */
function mainGroove(track: Track): number | null {
  const count = new Map<number, number>();
  for (const g of track.grooves ?? []) {
    if (!g || g.length >= track.lanes) continue;
    const L = g[0] ?? 0;
    count.set(L, (count.get(L) ?? 0) + 1);
  }
  let best: number | null = null;
  for (const [L, n] of count) if (best === null || n > (count.get(best) ?? 0)) best = L;
  return best;
}

/**
 * How much of the gap to flat out a full swoop closes on this track
 * (`SWOOP.reach`): by kind, with flat intermediates (banking up to
 * `SWOOP.flatBanking`) their own, lower, so the brake comes back where the
 * real tracks need it (Nolan, Dec 11).
 */
export function swoopReach(track: Track): number {
  if (track.kind === 'intermediate' && track.banking <= SWOOP.flatBanking) return SWOOP.reach.flat;
  return SWOOP.reach[track.kind];
}

/** The lane in `lanes` closest to `lane`. */
function nearest(lanes: readonly number[], lane: number): number {
  let best = lanes[0] ?? 0;
  for (const L of lanes) if (Math.abs(L - lane) < Math.abs(best - lane)) best = L;
  return best;
}

/**
 * Turn speed × from a car's setup in its lane (SETUP): the player's from
 * `config.setup`, an AI car's from its grid spot with its stars as the chief.
 */
export function carSetupFactor(race: RaceState, c: Car): number {
  if (!setupMatters(race.track)) return 1;
  if (c.isPlayer) return setupFactor(race.track.lanes, c.lane, race.config.setup);
  if (!c.setup) return 1;
  return setupFactor(race.track.lanes, c.lane, {
    step: c.setup,
    quality: chiefQuality(c.rating) * SETUP.aiQuality,
  });
}

/** The lane a setup step runs: the bottom for low, the top for high. */
export function setupLane(track: Track, step: number): number {
  return step < 0 ? 0 : step > 0 ? track.lanes - 1 : 1;
}

/**
 * The speed an AI car gains in a turn from the swoop, in its limit and its
 * pace alike: `SWOOP.aiArc` of the arc a player would get with a full dive
 * into the turn's groove (none where the groove already runs flat out).
 */
function aiArc(race: RaceState, c: Car): number {
  const reach = swoopReach(race.track);
  if (reach <= 0) return 0;
  const lane = grooveAt(race.track, c.s)?.[0] ?? 0;
  const ref = cornerLimit(race, { ...c, isPlayer: true, lane });
  const share = c.skill ? c.skill : SWOOP.aiArc[race.track.kind][race.config.difficulty];
  return share * reach * Math.max(0, playerFlatOut(race) - ref);
}

/** An equal-car AI driver's skill (0 to 1) from its stars (AI.equal). */
function aiSkill(rating: number, e: { swoop: number; swoopPerStar: number }): number {
  return clamp(e.swoop - e.swoopPerStar * (5 - rating), 0.05, 1);
}

/** Speed × on a straight for the straightaway groove (SWOOP.straightBonus). */
function straightGain(race: RaceState, c: Car): number {
  const lanes = race.track.straightGroove;
  // AI cars don't get it: they don't hold a lane for it, and giving them a
  // share in any lane made those tracks much harder (Music City Legend 0%).
  // AI cars don't get it: they don't hold a lane for it, and giving them a
  // share in any lane made those tracks much harder (Music City Legend 0%).
  if (!lanes || race.track.push > 0 || !c.isPlayer) return 1;
  const fit = Math.max(0, ...lanes.map((L) => 1 - Math.abs(c.lane - L)));
  return 1 + SWOOP.straightBonus * fit;
}

/**
 * Keeps the player's swoop credit (SWOOP): lanes dropped in the entry window
 * by how well they're timed, lanes climbed on the way out.
 */
function trackSwoop(race: RaceState, c: Car, dl: number, dt: number): void {
  if (race.track.push > 0) return;
  const w = SWOOP.window[race.config.difficulty];
  const sw = (race.swoop ??= { dive: 0, rise: 0, t: -9 });
  if (inCorner(race.track, c.s)) {
    sw.t = sw.t < 0 ? 0 : sw.t + dt;
  } else {
    sw.t = -distanceToCorner(race.track, c.s) / Math.max(1, c.v);
    if (sw.t < w.from) {
      sw.dive = 0;
      sw.rise = 0;
    }
  }
  if (dl < 0) {
    const t = sw.t;
    const weight =
      t < w.from || t > w.to
        ? 0
        : t < w.sweetFrom
          ? (t - w.from) / (w.sweetFrom - w.from)
          : t <= w.sweetTo
            ? 1
            : (w.to - t) / (w.to - w.sweetTo);
    sw.dive += -dl * weight;
  } else if (dl > 0 && turnProgress(race.track, c.s) >= SWOOP.riseFrom) {
    sw.rise += dl;
  }
}

/**
 * How hard the brake slows the car after it has been held `held` seconds:
 * a lift at first (half that in the draft, where the car ahead takes the
 * air), then up to PLAYER.brakeDecel over PLAYER.rampSeconds.
 */
export function brakeDecel(held: number, drafting = false): number {
  const lift = PLAYER.liftDecel * (drafting ? PLAYER.draftLift : 1);
  const r = clamp((held - PLAYER.liftSeconds) / PLAYER.rampSeconds, 0, 1);
  return lift + (PLAYER.brakeDecel - lift) * r;
}

/** Hold or release the brake. While held it overrides Push. */
export function setBrake(race: RaceState, down: boolean): void {
  if (race.brake !== down) record(race, 1, down ? 1 : 0);
  race.brake = down;
}

export function setPush(race: RaceState, down: boolean): void {
  if (race.push !== down) record(race, 0, down ? 1 : 0);
  if (!down) {
    race.push = false;
    return;
  }
  if (race.push) return;
  race.push = true;
  race.pressedAt = race.clock;
  if (
    race.phase === 'race' &&
    !race.launched &&
    !race.caution &&
    race.clock - race.greenAt < PLAYER.goodJumpWindow * (race.config.car ?? NEUTRAL_CAR).launch
  ) {
    race.player.boost = PLAYER.goodJumpSeconds;
    race.launched = true;
    race.events.push({ type: 'launch', result: 'good' });
  }
}

// ---------------------------------------------------------------------------
// Step

/** Advance the race by one fixed 60 Hz tick. The game loop calls this a whole number of times per frame. */
export function step(race: RaceState): void {
  if (race.phase === 'finished') return;
  race.tick++;
  if (race.phase === 'countdown') stepCountdown(race, SIM_DT);
  else if (race.caution) stepCaution(race, SIM_DT);
  else if (race.phase === 'race') stepRace(race, SIM_DT);
}

function stepCountdown(race: RaceState, dt: number): void {
  race.clock += dt;
  for (const c of race.cars) c.s += COUNTDOWN_SPEED * dt;
  const n = COUNTDOWN_SECONDS - Math.floor(race.clock);
  if (n > 0 && n !== race.lastCountdown) {
    race.lastCountdown = n;
    race.events.push({ type: 'countdown', n });
  }
  if (race.clock >= COUNTDOWN_SECONDS) {
    race.phase = 'race';
    race.events.push({ type: 'green' });
    launchAtGreen(race);
  }
}

/** Green flag with Gas already down: a perfect launch if it was pressed late enough. */
function launchAtGreen(race: RaceState): void {
  race.greenAt = race.clock;
  race.launched = false;
  if (!race.push) return;
  race.launched = true;
  const launch = (race.config.car ?? NEUTRAL_CAR).launch;
  if (race.pressedAt >= race.clock - PLAYER.perfectLaunchWindow * launch) {
    race.player.boost = PLAYER.perfectLaunchSeconds;
    race.events.push({ type: 'launch', result: 'perfect' });
  } else {
    race.events.push({ type: 'launch', result: 'early' });
  }
}

function stepRace(race: RaceState, dt: number): void {
  const { cars, player } = race;
  const P = playerCar(race);
  const rookie = race.config.difficulty === 'rookie';
  race.clock += dt;
  if (
    !race.launched &&
    race.clock - race.greenAt > PLAYER.goodJumpWindow * (race.config.car ?? NEUTRAL_CAR).launch
  ) {
    race.launched = true;
  }
  const eventsBefore = race.events.length;

  if (race.track.push > 0) findLines(race);
  race.brakeTime = race.brake ? race.brakeTime + dt : 0;

  // Speed and position.
  const base = baseSpeed(race.track);
  for (const c of cars) {
    const [ahead, gap] = carAhead(race, c);
    c.draft = ahead ? draftStrength(race, gap) : 0;
    c.drafting = c.draft >= DRAFT.on;
    // Equal-car AI, like you: no swoop with a slower car just ahead in its lane.
    if (c.skill) c.boxed = !!ahead && gap < AI.equalRoom && ahead.v < c.v + 1;
    let target: number;
    // Less power pulls less; the brakes are the same in every class, so a
    // slower car stops sooner and its brake point is easier to hit.
    let accel = ACCEL * (race.track.power ?? 1);
    let decel = BRAKE;
    if (c.isPlayer) {
      // Gas (race.push) held: full speed. Let go and the car coasts down.
      const car = race.config.car ?? NEUTRAL_CAR;
      target =
        base * (race.push ? Math.min(PLAYER.push * car.speed, race.track.topSpeed) : PLAYER.coast);
      if (!race.push) decel = PLAYER.coastDecel;
      target *= 1 + (PLAYER.draft - 1) * race.track.draft * car.draft * c.draft;
      if (race.track.push > 0) target *= pushFor(race, c);
      else if (player.bumping) target *= PLAYER.bump;
      // Braking beats Gas and every boost. It builds up the longer it's held.
      if (race.brake) {
        target = base * PLAYER.brake;
        decel = brakeDecel(race.brakeTime, c.drafting);
      }
      if (player.boost > 0) {
        target *= PLAYER.launchBoost;
        accel = PLAYER.launchAccel;
      }
    } else {
      target =
        base *
        aiFlatOut(race, c) *
        (1 + (AI.draft - 1) * race.track.draft * c.draft) *
        (race.track.push > 0 ? pushFor(race, c) : c.bumped > 0 ? AI.bumpedBoost : 1);
      // Rookie drivers can't hold a steady pace.
      if (c.style === 'rookie')
        target *= 1 + AI.rookieWobble * Math.sin(race.clock * 0.9 + c.id * 1.7);
    }
    if (c.isPlayer) target *= 1 - (player.damage / 100) * damageFor(race.config.difficulty).aero;
    if (c.spin > 0) target *= SPIN_SPEED;
    const corner = inCorner(race.track, c.s);
    if (!corner) target *= straightGain(race, c);
    // The racing line: the top of a corner carries more speed, the bottom is
    // shorter. AI drivers lift to their lane's limit. You have to do it
    // yourself with Gas and Brake: carry too much speed and the car scrubs,
    // then slides up a lane.
    if (corner) {
      const limit = turnLimit(race, c);
      // The AI drives each turn's groove and the swoop: its pace rises as its limit does.
      if (!c.isPlayer && !c.skill)
        target = (target * grooveGain(race, c) + aiArc(race, c)) * carSetupFactor(race, c);
      if (!c.isPlayer && target > limit) target = limit;
      if (c.isPlayer) {
        const feel = CORNER_FEEL[race.config.difficulty];
        // Past the middle of a swoop turn the car only pushes: it scrubs down
        // to the limit and never steps out.
        const exit =
          swoopReach(race.track) > 0 &&
          turnProgress(race.track, c.s) > SWOOP.exitFrom &&
          race.loose === 0;
        if (
          !exit &&
          race.loose === 0 &&
          c.v > limit + looseMargin(race.track, race.config.difficulty) &&
          race.phase === 'race'
        ) {
          race.loose = dt;
          race.looseCaught = false;
          // The hotter in, the further it scrubs down (Nolan, Dec 11: braking
          // right has to beat overcooking it).
          // Only where the brake is meant to matter: none on banked tracks.
          const brakeShare = Math.max(0, 1 - swoopReach(race.track) / SWOOP.reach.intermediate);
          race.looseOver = Math.min(LINE.overMax, (c.v - limit) / limit) * brakeShare;
          race.events.push({ type: 'loose' });
        }
        // A stab of Brake soon after the car steps out catches it.
        if (race.loose > 0 && !race.looseCaught && race.brake && race.loose <= feel.catchWindow) {
          race.looseCaught = true;
        }
        const floor =
          (race.looseCaught ? LINE.catchFloor : LINE.looseFloor) -
          LINE.overCost * (race.looseOver ?? 0);
        if (race.loose > 0 && c.v <= limit * (floor + 0.01)) {
          race.loose = 0;
          // Like a brake point: the speed a hot entry cost comes back slowly
          // until the turn ends (CORNER_FEEL.cornerGain).
          if (race.looseOver) race.cornerCap = c.v;
          race.looseOver = 0;
        }
        if (exit && c.v > limit) {
          target = Math.min(target, limit);
          if (!race.brake) decel = LINE.scrub;
        } else if (race.loose > 0) {
          // Loose, the car scrubs below the limit.
          target = Math.min(target, limit * floor);
          decel = race.brake ? PLAYER.brakeDecel : LINE.scrub;
        } else if (c.v > limit) {
          // Over the limit but in control: Legend lets the extra speed bleed
          // off slowly (riding the edge); easier levels settle it at once.
          target = Math.min(target, limit);
          if (feel.edgeBleed > 0 && !race.brake) decel = feel.edgeBleed;
        } else {
          // At or under the limit Gas holds it there.
          target = Math.min(target, limit);
        }
      }
    } else if (c.isPlayer) race.loose = 0;
    if (c.isPlayer) {
      // Speed given up to the brake for a turn only comes back slowly until
      // the turn ends (exit speed: every brake point counts).
      const feel = CORNER_FEEL[race.config.difficulty];
      const near = corner || distanceToCorner(race.track, c.s) < LINE.capLook;
      if (!near || feel.cornerGain >= ACCEL) race.cornerCap = 0;
      else if (race.brake) race.cornerCap = c.v;
      else if (race.cornerCap) {
        // Only the last few units/s under the limit come back slowly: a hard
        // brake out of a box still gets most of its speed back at once.
        race.cornerCap += feel.cornerGain * dt;
        const floor = turnLimit(race, c) - LINE.capBand;
        target = Math.min(target, Math.max(race.cornerCap, c.v, floor));
      }
    }
    // Superspeedways: near top speed the car carries its momentum, so the
    // draft and the push build a run slowly and losing them costs slowly.
    // Brakes, coasting and contact (spins) still bite at once.
    if (
      race.track.push > 0 &&
      c.spin <= 0 &&
      c.v > base * SUPER.above &&
      !(c.isPlayer && (race.brake || player.boost > 0))
    ) {
      accel = Math.min(accel, SUPER.accel);
      if (decel === BRAKE) decel = SUPER.drag;
    }
    c.v += clamp(target - c.v, -decel * dt, accel * dt);
    const shortcut = corner
      ? 1 -
        (LINE.shortcut * laneShortcut(race) * laneOffset(race.track, c.lane)) /
          turnRadius(race.track, c.s)
      : 1;
    c.s += c.v * shortcut * dt;
    const ld = c.laneTarget - c.lane;
    const laneRate = race.track.push > 0 ? SUPER.laneChangeRate : LANE_CHANGE_RATE;
    const dl = Math.sign(ld) * Math.min(Math.abs(ld), laneRate * dt);
    c.lane += dl;
    if (c.isPlayer && race.phase === 'race') trackSwoop(race, c, dl, dt);
  }
  slideUp(race, P, dt);

  // No overlapping in a lane: the trailing car stops on the bumper of the one
  // ahead. A small overlap (normal bumper riding) is fixed at once; a big one,
  // from merging into a lane just behind a car, is eased out over a few ticks
  // so the car tucks in instead of popping backwards.
  player.bumping = false;
  for (const c of runningOrder(race)) {
    const [ahead, gap] = carAhead(race, c);
    if (ahead && gap < BUMPER_GAP) {
      const closing = c.v - ahead.v;
      // The player can dump the car ahead; AI cars only dump the player on Legend
      // (elsewhere they lift in time).
      const aiDumps = ahead.isPlayer && race.config.difficulty === 'legend';
      if (closing > DAMAGE.bumpSpeed && (c.isPlayer || aiDumps)) dump(race, c, ahead, closing);
      const overlap = BUMPER_GAP - gap;
      c.s -= Math.min(overlap, Math.max(TUCK_IN_INSTANT, TUCK_IN_RATE * dt));
      c.v = Math.min(c.v, ahead.v);
      if (c.isPlayer && race.push && !race.brake && !ahead.isPlayer) {
        player.bumping = true;
        ahead.bumped = AI.bumpedSeconds;
        ahead.pressure += dt;
      }
    }
  }

  // AI lane choices.
  const leaderCar = race.track.push > 0 ? runningOrder(race)[0] : undefined;
  const legend = race.config.difficulty === 'legend';
  const moveOverBase = rookie
    ? AI.moveOverAfterRookie
    : legend
      ? AI.moveOverAfterLegend
      : AI.moveOverAfterPro;
  for (const c of cars) {
    if (c.isPlayer) continue;
    c.cooldown -= dt;
    if (c.bumped > 0) c.bumped -= dt;
    if (c.spin > 0) c.spin -= dt;
    if (c.grudge > 0) c.grudge -= dt;
    const behindP = trackGap(race, c, P);
    const sameLaneP = Math.abs(P.lane - c.lane) < 0.6;
    const onBumper = behindP < 0 && behindP > -(CAR_LENGTH + 4) && sameLaneP;
    // A car being lapped gets out of the way quickly, whoever is lapping it.
    const lapper = lappingCarOnBumper(race, c);
    c.pressure = onBumper || lapper ? c.pressure + dt : Math.max(0, c.pressure - dt);
    if (c.cooldown > 0 || Math.abs(c.lane - c.laneTarget) > 0.05) continue;
    // On Rookie every car moves over quickly; on Pro and up it depends on the driver.
    const styleScale = rookie ? 1 : AI.moveOverScale[c.style];
    const moveOverAfter = lapper ? AI.lappedMoveOver : moveOverBase * styleScale;
    // A car holding a grudge won't move over for you.
    const grudge = c.grudge > 0 || !!c.rival;
    const yields = lapper || !grudge;
    if (yields && c.pressure > moveOverAfter) {
      for (const lane of [c.laneTarget + 1, c.laneTarget - 1]) {
        if (!validLane(race, lane) || !laneClearFor(race, lane, c)) continue;
        c.laneTarget = lane;
        c.cooldown = 3;
        c.pressure = 0;
        if (rookie && !lapper) race.events.push({ type: 'moved-over', carId: c.id });
        break;
      }
      if (c.cooldown > 0) continue;
    }
    // Blockers (Pro and up) slide into your lane when you close in alongside.
    // On Legend aggressive drivers block too, and so does anyone with a grudge.
    const blocks =
      !rookie && (c.style === 'blocker' || grudge || (legend && c.style === 'aggressive'));
    const blockRate = grudge ? AI.grudgeBlockRate : legend ? AI.legendBlockRate : AI.blockRate;
    if (blocks && race.phase === 'race' && !isLapping(race, P, c)) {
      const lane = Math.round(P.laneTarget);
      const adjacent = Math.abs(lane - c.laneTarget) === 1 && Math.abs(P.lane - lane) < 0.1;
      const threat = P.v > c.v + AI.blockClosing || P.drafting;
      if (
        adjacent &&
        threat &&
        behindP < -AI.blockMinGap &&
        behindP > -AI.blockMaxGap &&
        laneClearFor(race, lane, c, P) &&
        nextFloat(race.aiRng) < blockRate * dt
      ) {
        c.laneTarget = lane;
        c.cooldown = AI.blockCooldown;
        race.events.push({ type: 'block', carId: c.id });
        continue;
      }
    }
    const [ahead, gap] = carAhead(race, c);
    // Superspeedways: a leader that has cleared the line alongside moves down
    // in front of it, so that line pushes it instead of passing it back.
    if (
      race.track.push > 0 &&
      race.phase === 'race' &&
      c === leaderCar &&
      c.cooldown <= 0 &&
      nextFloat(race.aiRng) < PUSH.takeLineRate * dt
    ) {
      const lane = lineToTake(race, c);
      if (lane !== null) {
        c.laneTarget = lane;
        c.cooldown = PUSH.stayTogether;
        continue;
      }
    }
    // Superspeedways: the second car in a line, with cars pushing it, pulls
    // out to pass the line's front car and takes its line with it, so lines
    // swap the lead instead of following the leader.
    if (
      race.track.push > 0 &&
      race.phase === 'race' &&
      ahead &&
      gap < BUMPER_GAP + PUSH.range + 8 &&
      !ahead.drafting &&
      (ahead.isPlayer || ahead.cooldown <= 0) &&
      (c.line ?? 0) >= (ahead === leaderCar ? PUSH.leaderPullOutLine : PUSH.pullOutLine) &&
      nextFloat(race.aiRng) < (ahead === leaderCar ? PUSH.leaderPullOutRate : PUSH.pullOutRate) * dt
    ) {
      const side = nextFloat(race.aiRng) < 0.5 ? 1 : -1;
      for (const lane of [c.laneTarget + side, c.laneTarget - side]) {
        if (!validLane(race, lane) || !laneClearFor(race, lane, c)) continue;
        c.laneTarget = lane;
        c.cooldown = PUSH.stayTogether;
        pullPushers(race, c, lane);
        break;
      }
      if (c.cooldown > 0) continue;
    }
    // Catching a leader who is out front alone, with a line going after it
    // in the next lane: join the line instead of pushing the leader.
    if (
      race.track.push > 0 &&
      race.phase === 'race' &&
      ahead === leaderCar &&
      (ahead.line ?? 0) === 0 &&
      gap < DRAFT_RANGE &&
      nextFloat(race.aiRng) < PUSH.joinRate * dt
    ) {
      const lane = lineAlongside(race, c);
      if (lane !== null) {
        c.laneTarget = lane;
        c.cooldown = PUSH.stayTogether;
        continue;
      }
    }
    const aggressive = c.style === 'aggressive';
    const look = aggressive ? AI.aggressivePassLook : AI.passLook;
    const slower = aggressive ? 0.998 : 0.995;
    if (ahead && gap < look && ahead.v < baseSpeed(race.track) * c.pace * slower) {
      for (const lane of [c.laneTarget - 1, c.laneTarget + 1]) {
        if (!validLane(race, lane)) continue;
        if (laneClearFor(race, lane, c)) {
          c.laneTarget = lane;
          break;
        }
      }
      c.cooldown = 1.5 + nextFloat(race.rng) * 2;
    } else if (
      c.laneTarget !== c.preferredLane &&
      nextFloat(race.rng) < 0.15 * dt &&
      !(race.track.push > 0 && inALine(race, c))
    ) {
      const lane = c.laneTarget + Math.sign(c.preferredLane - c.laneTarget);
      if (laneClearFor(race, lane, c)) {
        c.laneTarget = lane;
        c.cooldown = 2.5;
      }
    } else if (c.style === 'rookie' && nextFloat(race.aiRng) < AI.rookieWander * dt) {
      // Rookies wander between lanes now and then.
      const lane = c.laneTarget + (nextFloat(race.aiRng) < 0.5 ? -1 : 1);
      if (validLane(race, lane) && laneClearFor(race, lane, c)) {
        c.laneTarget = lane;
        c.cooldown = 2.5;
      }
    }
  }

  if (player.boost > 0) player.boost -= dt;
  if (P.spin > 0) P.spin -= dt;

  // Passes: spots gained under green.
  const pos = position(race, P);
  if (pos < race.stats.lastPosition) race.stats.passes += race.stats.lastPosition - pos;
  race.stats.lastPosition = pos;
  if (P.drafting) race.stats.draftSeconds += dt;
  const st = race.stats;
  if (st.restartFrom > 0 && race.clock - race.lastGreen >= RESTART_WINDOW) {
    st.restartGains += Math.max(0, st.restartFrom - pos);
    st.restartFrom = -1;
  }

  if (lapAndFinish(race)) return;
  maybeCaution(race, eventsBefore, dt);
}

/** Lap events, and the checkered flag. True when the race just finished. */
function lapAndFinish(race: RaceState): boolean {
  const { player } = race;
  const P = playerCar(race);
  lineCrossing(race, P);
  fieldCrossings(race, P);
  const lap = currentLap(race);
  if (lap !== race.lap) {
    race.lap = lap;
    race.events.push({ type: 'lap', lap, lapsToGo: race.config.laps - lap + 1 });
  }
  if (P.s >= race.finishLine || player.out) {
    race.phase = 'finished';
    race.push = false;
    const out = player.out;
    race.events.push({
      type: 'finished',
      position: out ? race.cars.length : position(race, P),
      out,
    });
    return true;
  }
  return false;
}

/** At the start/finish line: lap time, and a lap led if the player is in front. */
function lineCrossing(race: RaceState, P: Car): void {
  const st = race.stats;
  if (P.s < race.track.startLine) return;
  const crossed = Math.floor((P.s - race.track.startLine) / race.track.length) + 1;
  if (crossed <= st.crossings) return;
  st.crossings = crossed;
  if (st.lineAt >= 0) {
    const lap = race.clock - st.lineAt;
    st.lastLap = lap;
    st.lastLapNo = crossed - 1;
    if (st.bestLap === 0 || lap < st.bestLap) st.bestLap = lap;
    if (position(race, P) === 1) st.lapsLed++;
    const leader = runningOrder(race)[0];
    if (leader && !st.leaders.includes(leader.id)) st.leaders.push(leader.id);
  }
  st.lineAt = race.clock;
}

/** Lap times for the other cars, kept only as the field's best green lap. */
function fieldCrossings(race: RaceState, P: Car): void {
  const st = race.stats;
  const lines = (st.fieldLines ??= {});
  const { startLine, length } = race.track;
  for (const car of race.cars) {
    if (car === P || car.s < startLine) continue;
    const crossed = Math.floor((car.s - startLine) / length) + 1;
    const line = lines[car.id];
    if (!line) {
      lines[car.id] = [crossed, race.clock];
      continue;
    }
    if (crossed <= line[0]) continue;
    if (line[1] >= 0 && crossed === line[0] + 1) {
      const lap = race.clock - line[1];
      if (!st.fieldBest || lap < st.fieldBest) st.fieldBest = lap;
    }
    line[0] = crossed;
    line[1] = race.clock;
  }
}

// ---------------------------------------------------------------------------
// Cautions

/**
 * Pro and up: a spin this tick, or a random incident in the field, brings out
 * the yellow, as long as there's been some green racing and the end is not too
 * close.
 */
function maybeCaution(race: RaceState, eventsBefore: number, dt: number): void {
  if (race.config.difficulty === 'rookie' || race.phase !== 'race') return;
  let spun: number | null = null;
  for (let i = eventsBefore; i < race.events.length; i++) {
    const e = race.events[i];
    if (e?.type === 'spin') spun = e.carId;
  }
  // Always draw, so the incident stream doesn't depend on what else happened.
  const roll = nextFloat(race.incidentRng);
  const who = nextFloat(race.incidentRng);
  const leader = runningOrder(race)[0];
  if (!leader) return;
  const lapsLeft = (race.finishLine - leader.s) / race.track.length;
  if (race.clock - race.lastGreen < CAUTION.greenSeconds || lapsLeft <= CAUTION.minLapsLeft) return;
  if (
    spun === null &&
    roll < CAUTION.incidentRate[race.config.difficulty] * (race.cars.length / 20) * dt
  ) {
    // Somebody spins on their own. Never the player.
    const ai = race.cars.filter((c) => !c.isPlayer);
    const car = ai[Math.floor(who * ai.length)];
    if (!car) return;
    car.spin = DAMAGE.dumpSpinSeconds;
    car.v *= DAMAGE.dumpHitSpeed;
    race.events.push({ type: 'spin', carId: car.id });
    spun = car.id;
  }
  if (spun !== null) startCaution(race, spun);
}

function startCaution(race: RaceState, carId: number): void {
  const L = race.track.length;
  const order = lineOrder(race);
  const leader = race.cars[order[0] ?? 0];
  if (!leader) return;
  const P = playerCar(race);
  const st = race.stats;
  const playerLed = order[0] === P.id;
  race.events.push({ type: 'caution', carId });
  st.cautions++;
  // The laps under yellow are skipped: the leader restarts `CAUTION.laps` line
  // crossings on, from the same spot as the start, and the field lines up
  // behind in running order, odd spots inside and even spots outside. Cars
  // keep the laps they were down.
  // Read before the loop: the leader is moved first, and every car's laps down
  // must come from where the leader was when the yellow came out.
  const leaderS = leader.s;
  const next = Math.floor((leaderS - race.track.startLine) / L) + 1;
  const restartLine = race.track.startLine + (next + CAUTION.laps - 1) * L;
  const front =
    restartLine - GRID_FRONT_GAP - COUNTDOWN_SPEED * (CAUTION.restartSeconds - COUNTDOWN_SECONDS);
  order.forEach((id, i) => {
    const car = race.cars[id];
    if (!car) return;
    const down = Math.max(0, Math.floor((leaderS - car.s) / L));
    const lane = i % 2;
    // The outside car sits a hair back so it stays a spot behind.
    car.s = front - (i >> 1) * GRID_ROW_GAP - lane * CAUTION.stagger - down * L;
    car.lane = car.laneTarget = lane;
    car.v = COUNTDOWN_SPEED;
    car.spin = 0;
    car.drafting = false;
    car.bumped = 0;
    car.line = 0;
    car.pusher = -1;
    car.pressure = 0;
    if (!car.isPlayer) {
      car.preferredLane = car.setup ? setupLane(race.track, car.setup) : lane;
      car.cooldown = Math.max(car.cooldown, 1);
    }
  });
  race.caution = { order, greenAt: race.clock + CAUTION.restartSeconds, lastCountdown: 0 };
  race.loose = 0;
  race.cornerCap = 0;
  race.player.boost = 0;
  race.push = false;
  race.brake = false;
  race.brakeTime = 0;
  // Line crossings skipped under yellow: the leader is credited with them; no lap time.
  if (P.s >= race.track.startLine) {
    const crossed = Math.floor((P.s - race.track.startLine) / L) + 1;
    if (playerLed && st.crossings > 0) st.lapsLed += Math.max(0, crossed - st.crossings);
    st.crossings = Math.max(st.crossings, crossed);
  }
  st.lineAt = -1;
  // The field's laps through the caution aren't timed either: each car's count
  // jumps to where it was moved, and its clock starts at the next real crossing.
  const lines = (st.fieldLines ??= {});
  for (const car of race.cars) {
    if (car === P) continue;
    const crossed =
      car.s >= race.track.startLine ? Math.floor((car.s - race.track.startLine) / L) + 1 : 0;
    lines[car.id] = [crossed, -1];
  }
  st.lastPosition = position(race, P);
}

/** The line behind the leader: the running order, lapped cars at the back. */
function lineOrder(race: RaceState): number[] {
  return runningOrder(race).map((c) => c.id);
}

/** Lined up after a caution: roll toward the line, count down, then green. */
function stepCaution(race: RaceState, dt: number): void {
  const c = race.caution;
  if (!c) return;
  race.clock += dt;
  for (const car of race.cars) car.s += COUNTDOWN_SPEED * dt;
  const n = Math.ceil(c.greenAt - race.clock);
  if (n > 0 && n <= COUNTDOWN_SECONDS && n !== c.lastCountdown) {
    c.lastCountdown = n;
    race.events.push({ type: 'countdown', n });
  }
  race.stats.lastPosition = position(race, playerCar(race));
  if (race.clock < c.greenAt) return;
  race.caution = null;
  race.lastGreen = race.clock;
  for (const car of race.cars) car.pressure = 0;
  race.events.push({ type: 'green', restart: true });
  race.stats.restartFrom = position(race, playerCar(race));
  launchAtGreen(race);
}

/** Damage settings for the race's difficulty. */
export function damageFor(d: Difficulty): { scale: number; aero: number; canEndRace: boolean } {
  return DAMAGE[d];
}

function addDamage(race: RaceState, amount: number): void {
  const p = race.player;
  const cfg = damageFor(race.config.difficulty);
  const before = p.damage;
  const car = race.config.car ?? NEUTRAL_CAR;
  p.damage = Math.min(100, p.damage + amount * cfg.scale * car.damage);
  if (Math.floor(p.damage / 25) > Math.floor(before / 25)) {
    race.events.push({ type: 'damage', level: p.damage });
  }
  if (cfg.canEndRace && p.damage >= 100) p.out = true;
}

/**
 * A hard hit from behind ("dump", not a bump). Both cars lose speed. On Pro
 * and up the car that was hit spins; the player takes damage either way.
 */
function dump(race: RaceState, hitter: Car, hit: Car, closing: number): void {
  const rookie = race.config.difficulty === 'rookie';
  const other = hitter.isPlayer ? hit : hitter;
  if (closing <= DAMAGE.dumpSpeed) {
    // A hard bump (Nolan, Dec 9: not brutal): both cars scrub some speed and
    // the player takes a little damage, but nobody spins.
    hit.v *= DAMAGE.bumpHitSpeed;
    hitter.v *= DAMAGE.bumpHitterSpeed;
    if (hitter.isPlayer) holdGrudge(race, hit);
    race.stats.contacts++;
    if (hitter.isPlayer) race.stats.hits.push(hit.id);
    race.events.push({
      type: 'contact',
      otherId: other.id,
      kind: hitter.isPlayer ? 'bump' : 'dumped',
    });
    addDamage(race, DAMAGE.bumpBase + (closing - DAMAGE.bumpSpeed) * DAMAGE.bumpPerSpeed);
    return;
  }
  hit.v = Math.max(hit.v * DAMAGE.dumpHitSpeed, hit.v - closing * 0.3);
  hitter.v *= DAMAGE.dumpHitterSpeed;
  if (!rookie && hit.spin <= 0) {
    hit.spin = DAMAGE.dumpSpinSeconds;
    race.events.push({ type: 'spin', carId: hit.id });
    if (hitter.isPlayer) race.stats.wrecked.push(hit.id);
  }
  if (hitter.isPlayer) holdGrudge(race, hit);
  race.stats.contacts++;
  if (hitter.isPlayer) race.stats.hits.push(hit.id);
  race.events.push({
    type: 'contact',
    otherId: other.id,
    kind: hitter.isPlayer ? 'dump' : 'dumped',
  });
  addDamage(race, DAMAGE.dumpBase + closing * DAMAGE.dumpPerSpeed);
}

/** Legend: a car you made contact with holds a grudge for a while. */
function holdGrudge(race: RaceState, c: Car): void {
  if (race.config.difficulty !== 'legend' || c.isPlayer) return;
  if (c.grudge <= 0) race.events.push({ type: 'grudge', carId: c.id });
  c.grudge = AI.grudgeSeconds;
}

/**
 * Too fast in the top lane: there's no lane left to slide into, so the car
 * scrapes the wall. It loses speed, wobbles, and takes damage (none
 * on Rookie, which has no damage effect).
 */
/**
 * Loose in a corner for too long: the player's car slides up a lane, into
 * anyone who is there.
 */
function slideUp(race: RaceState, P: Car, dt: number): void {
  if (race.loose === 0) return;
  const before = race.loose;
  race.loose += dt;
  const slide = LINE.slideSeconds * (race.track.handling ?? 1);
  if (before >= slide || race.loose < slide) return;
  const lane = P.laneTarget + 1;
  // In the top lane the car pushes up against the wall and scrubs; it
  // doesn't hit it (Nolan, Dec 9: going in hot costs time, not the race).
  if (!validLane(race, lane)) return;
  const other = sideCar(race, lane);
  P.laneTarget = lane;
  race.events.push({ type: 'slid-up' });
  if (other && race.config.difficulty !== 'rookie') {
    P.v *= PLAYER.contactSpeed;
    other.v *= PLAYER.contactOtherSpeed;
    P.spin = PLAYER.contactSpinSeconds;
    race.stats.contacts++;
    race.stats.hits.push(other.id);
    race.events.push({ type: 'contact', otherId: other.id, kind: 'side' });
    holdGrudge(race, other);
    addDamage(race, DAMAGE.slide);
  } else if (other) {
    // Rookie: the other car gives way.
    other.laneTarget = Math.min(race.track.lanes - 1, lane + 1);
  }
}

/** A car right on this car's bumper that is a lap or more ahead of it. */
function lappingCarOnBumper(race: RaceState, c: Car): boolean {
  for (const o of race.cars) {
    if (o === c || Math.abs(o.lane - c.lane) >= 0.6 || !isLapping(race, o, c)) continue;
    const d = trackGap(race, c, o);
    if (d < 0 && d > -(CAR_LENGTH + 4)) return true;
  }
  return false;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
