/**
 * The race simulation, ported from prototype/index.html.
 *
 * Pure and deterministic: no DOM, no wall clock, and every random number comes
 * from the race's seeded RNG. The caller advances it with `step` and reads the
 * state; things the UI should announce come out as events, never as text.
 */
import { createRng, nextFloat, type Rng } from './rng';
import { PROTOTYPE_OVAL, type Track } from './track';
import {
  ACCEL,
  AI,
  BASE_SPEED,
  BRAKE,
  BUMPER_GAP,
  CAR_LENGTH,
  COUNTDOWN_SECONDS,
  COUNTDOWN_SPEED,
  DRAFT_RANGE,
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
  TUCK_IN_INSTANT,
  TUCK_IN_RATE,
} from './tuning';

export type Difficulty = 'rookie' | 'pro' | 'legend';
export type Phase = 'countdown' | 'race' | 'finished';
export type Spot = 'clear' | 'car' | 'wall';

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
  playerNumber?: string;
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
  /** In the draft of the car ahead this step. */
  drafting: boolean;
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
}

export interface PlayerState {
  /** Tire life, 0 to 100. */
  tire: number;
  /** Draft meter, 0 to 100; full turns the next lane change into a slingshot. */
  meter: number;
  sling: number;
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
  | { type: 'green' }
  | { type: 'launch'; result: 'perfect' | 'early' | 'good' }
  | { type: 'blocked'; dir: -1 | 1; reason: 'wall' | 'car' }
  /** side: you changed lanes into a car. dump: you hit the car ahead hard. dumped: a car hit you. */
  | { type: 'contact'; otherId: number; kind: 'side' | 'dump' | 'dumped' }
  | { type: 'spin'; carId: number }
  | { type: 'damage'; level: number }
  | { type: 'slingshot' }
  | { type: 'moved-over'; carId: number }
  | { type: 'lap'; lap: number; lapsToGo: number }
  | { type: 'finished'; position: number; out: boolean };

export interface RaceState {
  config: Readonly<Required<Omit<RaceConfig, 'aiNumbers'>>>;
  track: Track;
  rng: Rng;
  phase: Phase;
  /** Seconds since the countdown started. */
  clock: number;
  cars: Car[];
  /** Index of the player's car in `cars`. */
  playerIndex: number;
  player: PlayerState;
  push: boolean;
  /** Clock time Push was last pressed. */
  pressedAt: number;
  launched: boolean;
  lastCountdown: number;
  lap: number;
  finishLine: number;
  stats: { slingshots: number; contacts: number };
  /** Events since the caller last drained them. */
  events: RaceEvent[];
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
      num: isPlayer ? playerNumber : (numbers[ai++] ?? '?'),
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
    };
    if (!isPlayer) {
      car.pace = pro
        ? AI.proPaceMin + nextFloat(rng) * AI.proPaceSpread
        : AI.rookiePaceMin + nextFloat(rng) * AI.rookiePaceSpread;
      car.preferredLane = nextFloat(rng) < 0.5 ? 0 : 1;
    }
    cars.push(car);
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
    },
    track,
    rng,
    phase: 'countdown',
    clock: 0,
    cars,
    playerIndex: config.playerSlot,
    player: { tire: 100, meter: 0, sling: 0, boost: 0, bumping: false, damage: 0, out: false },
    push: false,
    pressedAt: -9,
    launched: false,
    lastCountdown: 0,
    lap: 1,
    finishLine: track.startLine + config.laps * track.length,
    stats: { slingshots: 0, contacts: 0 },
    events: [],
  };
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
export function carAhead(race: RaceState, c: Car): [Car | null, number] {
  let ahead: Car | null = null;
  let gap = 1e9;
  for (const o of race.cars) {
    if (o === c || Math.abs(o.lane - c.lane) >= 0.6) continue;
    const d = o.s - c.s;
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
  return race.cars.find(
    (o) => o !== p && inLane(o, lane) && o.s - p.s > -SIDE_BEHIND && o.s - p.s < SIDE_AHEAD,
  );
}

function laneClearFor(race: RaceState, lane: number, c: Car): boolean {
  return !race.cars.some(
    (o) =>
      o !== c &&
      inLane(o, lane) &&
      o.s - c.s > -(o.isPlayer ? 30 : 18) &&
      o.s - c.s < CAR_LENGTH + 6,
  );
}

function validLane(race: RaceState, lane: number): boolean {
  return lane >= 0 && lane <= race.track.lanes - 1;
}

/** Race position of a car, 1 for the leader. */
export function position(race: RaceState, c: Car): number {
  let ahead = 0;
  for (const o of race.cars) if (o !== c && o.s > c.s) ahead++;
  return 1 + ahead;
}

/** Cars in running order, leader first. */
export function runningOrder(race: RaceState): Car[] {
  return [...race.cars].sort((a, b) => b.s - a.s);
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

/** Speed in mph for the HUD. */
export function toMph(v: number): number {
  return (v / BASE_SPEED) * MPH_AT_BASE;
}

// ---------------------------------------------------------------------------
// Player input

/** Move the player one lane down (-1) or up (+1). */
export function shiftLane(race: RaceState, dir: -1 | 1): void {
  const p = playerCar(race);
  if (race.phase !== 'race' || p.spin > 0) return;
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
    p.v *= PLAYER.contactSpeed;
    other.v *= PLAYER.contactOtherSpeed;
    race.player.tire = Math.max(0, race.player.tire - PLAYER.contactTireLoss);
    p.spin = PLAYER.contactSpinSeconds;
    race.stats.contacts++;
    race.events.push({ type: 'contact', otherId: other.id, kind: 'side' });
    addDamage(race, DAMAGE.side);
    return;
  }
  p.laneTarget = lane;
  if (race.player.meter >= 100) {
    race.player.sling = PLAYER.slingshotSeconds;
    race.player.meter = 0;
    race.stats.slingshots++;
    race.events.push({ type: 'slingshot' });
  }
}

/** Press or release Push. */
export function setPush(race: RaceState, down: boolean): void {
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
    race.clock - COUNTDOWN_SECONDS < PLAYER.goodJumpWindow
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
  if (race.phase === 'countdown') stepCountdown(race, SIM_DT);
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
    if (race.push) {
      race.launched = true;
      if (race.pressedAt >= COUNTDOWN_SECONDS - PLAYER.perfectLaunchWindow) {
        race.player.boost = PLAYER.perfectLaunchSeconds;
        race.events.push({ type: 'launch', result: 'perfect' });
      } else {
        race.events.push({ type: 'launch', result: 'early' });
      }
    }
  }
}

function stepRace(race: RaceState, dt: number): void {
  const { cars, player } = race;
  const P = playerCar(race);
  const rookie = race.config.difficulty === 'rookie';
  race.clock += dt;
  if (!race.launched && race.clock - COUNTDOWN_SECONDS > PLAYER.goodJumpWindow) {
    race.launched = true;
  }

  // Speed and position.
  for (const c of cars) {
    const [ahead, gap] = carAhead(race, c);
    c.drafting = !!ahead && gap < DRAFT_RANGE;
    let target: number;
    let accel = ACCEL;
    if (c.isPlayer) {
      const grip = rookie ? 1 : PLAYER.gripBase + (PLAYER.gripFromTires * player.tire) / 100;
      target = BASE_SPEED * grip * (race.push ? PLAYER.push : 1);
      if (c.drafting) target *= PLAYER.draft;
      if (player.sling > 0) target *= PLAYER.slingshot;
      if (player.bumping) target *= PLAYER.bump;
      if (player.boost > 0) {
        target *= PLAYER.launchBoost;
        accel = PLAYER.launchAccel;
      }
    } else {
      target =
        BASE_SPEED * c.pace * (c.drafting ? AI.draft : 1) * (c.bumped > 0 ? AI.bumpedBoost : 1);
    }
    if (c.isPlayer) target *= 1 - (player.damage / 100) * damageFor(race.config.difficulty).aero;
    if (c.spin > 0) target *= SPIN_SPEED;
    c.v += clamp(target - c.v, -BRAKE * dt, accel * dt);
    c.s += c.v * dt;
    const ld = c.laneTarget - c.lane;
    c.lane += Math.sign(ld) * Math.min(Math.abs(ld), LANE_CHANGE_RATE * dt);
  }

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
      if (closing > DAMAGE.dumpSpeed && (c.isPlayer || aiDumps)) dump(race, c, ahead, closing);
      const overlap = BUMPER_GAP - gap;
      c.s -= Math.min(overlap, Math.max(TUCK_IN_INSTANT, TUCK_IN_RATE * dt));
      c.v = Math.min(c.v, ahead.v);
      if (c.isPlayer && race.push && !ahead.isPlayer) {
        player.bumping = true;
        ahead.bumped = AI.bumpedSeconds;
        ahead.pressure += dt;
      }
    }
  }

  // AI lane choices.
  const moveOverAfter = rookie ? AI.moveOverAfterRookie : AI.moveOverAfterPro;
  for (const c of cars) {
    if (c.isPlayer) continue;
    c.cooldown -= dt;
    if (c.bumped > 0) c.bumped -= dt;
    if (c.spin > 0) c.spin -= dt;
    const onBumper = P.s < c.s && c.s - P.s < CAR_LENGTH + 4 && Math.abs(P.lane - c.lane) < 0.6;
    c.pressure = onBumper ? c.pressure + dt : Math.max(0, c.pressure - dt);
    if (c.cooldown > 0 || Math.abs(c.lane - c.laneTarget) > 0.05) continue;
    if (c.pressure > moveOverAfter) {
      for (const lane of [c.laneTarget + 1, c.laneTarget - 1]) {
        if (!validLane(race, lane) || !laneClearFor(race, lane, c)) continue;
        c.laneTarget = lane;
        c.cooldown = 3;
        c.pressure = 0;
        if (rookie) race.events.push({ type: 'moved-over', carId: c.id });
        break;
      }
      if (c.cooldown > 0) continue;
    }
    const [ahead, gap] = carAhead(race, c);
    if (ahead && gap < 30 && ahead.v < BASE_SPEED * c.pace * 0.995) {
      for (const lane of [c.laneTarget - 1, c.laneTarget + 1]) {
        if (!validLane(race, lane)) continue;
        if (laneClearFor(race, lane, c)) {
          c.laneTarget = lane;
          break;
        }
      }
      c.cooldown = 1.5 + nextFloat(race.rng) * 2;
    } else if (c.laneTarget !== c.preferredLane && nextFloat(race.rng) < 0.15 * dt) {
      const lane = c.laneTarget + Math.sign(c.preferredLane - c.laneTarget);
      if (laneClearFor(race, lane, c)) {
        c.laneTarget = lane;
        c.cooldown = 2.5;
      }
    }
  }

  // Player meters.
  player.meter = clamp(
    player.meter +
      (player.bumping
        ? PLAYER.meterFillBump
        : P.drafting
          ? PLAYER.meterFillDraft
          : -PLAYER.meterDecay) *
        dt,
    0,
    100,
  );
  if (!rookie) {
    player.tire = Math.max(
      0,
      player.tire - (race.push ? PLAYER.tireWearPush : PLAYER.tireWearCruise) * dt,
    );
  }
  if (player.sling > 0) player.sling -= dt;
  if (player.boost > 0) player.boost -= dt;
  if (P.spin > 0) P.spin -= dt;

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
  }
}

/** Damage settings for the race's difficulty. */
export function damageFor(d: Difficulty): { scale: number; aero: number; canEndRace: boolean } {
  return DAMAGE[d];
}

function addDamage(race: RaceState, amount: number): void {
  const p = race.player;
  const cfg = damageFor(race.config.difficulty);
  const before = p.damage;
  p.damage = Math.min(100, p.damage + amount * cfg.scale);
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
  hit.v = Math.max(hit.v * DAMAGE.dumpHitSpeed, hit.v - closing * 0.3);
  hitter.v *= DAMAGE.dumpHitterSpeed;
  if (!rookie && hit.spin <= 0) {
    hit.spin = DAMAGE.dumpSpinSeconds;
    race.events.push({ type: 'spin', carId: hit.id });
  }
  const other = hitter.isPlayer ? hit : hitter;
  race.stats.contacts++;
  race.events.push({
    type: 'contact',
    otherId: other.id,
    kind: hitter.isPlayer ? 'dump' : 'dumped',
  });
  addDamage(race, DAMAGE.dumpBase + closing * DAMAGE.dumpPerSpeed);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
