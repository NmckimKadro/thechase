/**
 * The chase-view race: free steering on a banked oval, seen from behind the
 * car. Pure and deterministic like `src/sim/`: no DOM, a seeded RNG and a fixed
 * 60 Hz step. Cars are bodies on a flat plane (the view adds the banking);
 * every car, yours and the AI's, runs the same physics.
 *
 * The driving in short: the car turns as hard as you ask, up to a little past
 * what the tires hold. Past that it slides, and a slide scrubs speed. Light
 * contact costs nothing; a hard hit, a hard wall or a spin does damage, and a
 * spin brings out the yellow.
 */
import type { Difficulty, DriverStyle } from '../sim';
import { turnsOf, type Track } from '../sim/track';
import { pathPos, pieceAt, pieces, scaleTo, type Corner, type Path } from '../sim/shape';
import { CHASE, TEMPLATES, type Template } from './tuning';
import { bankGrip } from './banking';
import { indexAt, raceLine, sample, type RaceLine } from './line';
import { hillProfile, loadAt, slopeAt, type Hill } from './hills';
import { ELEVATION } from '../data/elevation';
import { newTrace, traceCar, traceLap, type Trace } from './trace';

export const DT = 1 / 60;

/** A track as this race drives it: a stadium oval, sized from the game's track. */
export interface ChaseTrack extends Template {
  id: string;
  name: string;
  /** Speed shown at top speed. */
  mph: number;
  /** Banking in degrees: straights, the steepest turn. */
  bank: [number, number];
  /** Each turn's banking, degrees (in the order of `turns`), and a dogleg's that isn't a turn. */
  turnBanks: number[];
  doglegBank: number;
  /** The banking `grip` was worked out for: a turn banked more grips more, one banked less grips less. */
  gripBank: number;
  /** How the grip `high` adds is spread up the track: 1 evenly, more to save it for the wall (a top groove). */
  highPow: number;
  /** A wall groove (CHASE.wall): the quick way round is up by the wall. */
  wall: boolean;
  /** The first lap here (CHASE.firstLap.tracks): how firmly the AI holds two rows, how close it dives from. */
  first: { rows: number; look: number };
  /** The outline as straights and arcs, and its turns (doglegs and long sweeps aren't turns). */
  path: Path;
  turns: { s0: number; s1: number; r: number; dir: 1 | -1 }[];
  /** A road course: turns both ways, flat, grass and a barrier on both sides. */
  road: boolean;
  /** Which side the outside of the circuit is: 1 the right of travel (counterclockwise), -1 the left. */
  out: 1 | -1;
  /** The lap, the start line, half the width. `R` is the tightest turn's radius. */
  len: number;
  sf: number;
  o: number;
  /** The road's rise and fall round the lap (hills.ts), or null where it's flat. */
  hill: Hill | null;
}

export interface ChaseEntry {
  num: string;
  /** Share of the corner speed this driver carries (1 is the limit). */
  skill: number;
  /** Top speed as a share of the track's. */
  pace: number;
  /** How they race (drawn from the seed when left out). */
  style?: DriverStyle;
  /** Rounds the car's setup misses the ideal by, + loose, - tight (Legend career; none: no effect). */
  balance?: number;
  /** An AI car's grip from its team's chassis and its driver's rating, × (yours is `ChaseSetup.car`). */
  grip?: number;
  /** The driver's stars, for how they hold up under pressure (3 when left out). */
  stars?: number;
}

export interface ChaseCar {
  i: number;
  num: string;
  player: boolean;
  x: number;
  y: number;
  /** Heading, radians. */
  h: number;
  vx: number;
  vy: number;
  v: number;
  /** Extra spin from a knock, and the steering's turn rate. */
  w: number;
  yaw: number;
  /** Along the lap, across the track (0 the middle, up toward the wall). */
  s: number;
  d: number;
  dRate: number;
  /** Pack tracks, your car: the lane it holds while the slider is centered. */
  keep: number;
  /** Distance raced from the line, counting laps. */
  prog: number;
  lap: number;
  slip: number;
  spin: boolean;
  gas: number;
  brake: number;
  /** The line the AI is steering for. */
  dT: number;
  gridD: number;
  draft: number;
  draftBy: number;
  pushed: number;
  /** 0 to 100. */
  damage: number;
  wallT: number;
  onGrass: boolean;
  done: boolean;
  place: number;
  finishTime: number;
  skill: number;
  pace: number;
  gripMul: number;
  damageMul: number;
  /** How much the damage slows the car: 1, or less for your car on the easier levels. */
  hurtK: number;
  lane: number;
  passD: number | null;
  passO: ChaseCar | null;
  /** The gap to the car being passed when the pass began. */
  passGap: number;
  passT: number;
  /** Seconds stuck close behind the same car (the AI pulls out to pass after `CHASE.stuck`). */
  stuck: number;
  /** Pack tracks: seconds since this car last gained a spot (it gets restless sitting in line). */
  content: number;
  lastPlace: number;
  bold: number;
  /** The car's setup: -2 (built for the bottom) to 2 (built for the wall), and how well it was done, 0 to 1. */
  setup: number;
  setupQ: number;
  /** Rounds the setup misses the ideal by (+ loose, - tight), or null where setups don't count. */
  balance: number | null;
  /** How they race, and what that does: the gap they leave, how late they brake, how much their laps vary. */
  style: DriverStyle;
  room: number;
  late: number;
  wobble: number;
  /** The driver's own corner skill; `skill` moves round it lap to lap. */
  skill0: number;
  /** How easily they crack: their share of `CHASE.pressure.chance`, from stars and style. */
  shaky: number;
  /** Seconds a car has been on this one's bumper (AI cars off the pack tracks). */
  pressed: number;
  /** Seconds left of a mistake: running wide and slow after missing a corner. */
  errT: number;
  /** Clock at the last line crossing under green, or -1. */
  lineAt: number;
  draftN: number;
  pushN: number;
  /** Green laps timed: the best, their sum and how many (for the race log). */
  best: number;
  lapSum: number;
  lapN: number;
}

export type ChaseEvent =
  | { type: 'green'; restart: boolean }
  | { type: 'caution' }
  | { type: 'restart' }
  /** The crew's read of how your car feels: + loose, - tight, in rounds. */
  | { type: 'feel'; feel: number }
  | { type: 'out' }
  | { type: 'spin'; car: number }
  /** An AI driver missed a corner with a car on its bumper. */
  | { type: 'mistake'; car: number }
  | { type: 'wall'; car: number; x: number; y: number; mag: number }
  | { type: 'hit' | 'rub'; a: number; b: number; x: number; y: number; mag: number };

export interface ChaseStats {
  passes: number;
  lapsLed: number;
  /** Car indexes leading each time you crossed the line. */
  leaders: number[];
  contacts: number;
  hits: number[];
  wrecked: number[];
  draftSeconds: number;
  bestLap: number;
  lastLap: number;
  /** Every green lap you timed, in order. */
  laps: number[];
  fieldBest: number;
  cautions: number;
  restartGains: number;
}

export interface ChaseInput {
  /** 1 full left, -1 full right. */
  steer: number;
  gas: number;
  brake: number;
}

export interface ChaseRace {
  t: ChaseTrack;
  n: number;
  laps: number;
  time: number;
  tick: number;
  green: boolean;
  greenAt: number;
  /** When the first green was due (restarts move greenAt). */
  startAt: number;
  greenTime: number;
  caution: number;
  cautions: boolean;
  cars: ChaseCar[];
  order: ChaseCar[];
  player: ChaseCar;
  events: ChaseEvent[];
  finished: number;
  over: boolean;
  rand: () => number;
  stats: ChaseStats;
  lastPlace: number;
  restartFrom: number;
  /** Who you last touched and when, to tell whose spin was yours. */
  touched: Map<number, number>;
  /** How the race was driven, for the race log (trace.ts). */
  trace: Trace;
  /** Damage that ends your race, and whether it did. */
  outAt: number;
  out: boolean;
  /** Rounds changed under this caution, and all race. */
  cautionAdjust: number;
  adjusted: number;
  /** Your lap the crew radios how the car feels after (Infinity: said already). */
  feelLap: number;
}

export interface ChaseSetup {
  track: ChaseTrack;
  seed: number;
  laps: number;
  /** The whole grid in order, your car included. */
  entries: ChaseEntry[];
  playerSlot: number;
  /** Your car: top speed, grip and how easily it damages (1 is neutral). */
  car?: { speed: number; grip: number; damage: number };
  /** Your car's setup: the step (-2 low to 2 high) and the crew chief's quality, 0 to 1. */
  setup?: { step: number; quality: number };
  cautions?: boolean;
  /** Damage that ends your race (Legend: CHASE.outAt); left out, damage only slows you. */
  outAt?: number;
  /** How much damage slows your car (CHASE.hurt by difficulty: none on Rookie, less on Pro); 1 without. */
  hurt?: number;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrapA = (a: number) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

/** The game's track as this race drives it. `power` is the car class's (lower series are slower). */
export function chaseTrack(track: Track, power = 1): ChaseTrack {
  const road = !!track.road;
  const tpl = road
    ? TEMPLATES.road
    : track.kind === 'superspeedway'
      ? TEMPLATES.super
      : track.kind === 'short'
        ? TEMPLATES.short
        : TEMPLATES.speedway;
  const len = clamp(CHASE.lapBase + CHASE.lapPerMile * track.miles, tpl.lap[0], tpl.lap[1]);
  // The track's own outline, scaled to the lap: a stadium oval of its straight and radius without one.
  const path = pieces(
    scaleTo(track.chaseShape ?? track.shape ?? stadium(track.straight, track.radius), len),
  );
  // On a road course every arc is a turn; on an oval, doglegs and long sweeps aren't.
  const turns: ChaseTrack['turns'] = road
    ? path.pieces.flatMap((p) =>
        p.kind === 'arc' ? [{ s0: p.s0, s1: p.s0 + p.len, r: p.r, dir: p.dir }] : [],
      )
    : turnsOf(path).map((u) => ({ s0: u.s0, s1: u.s1, r: u.r, dir: 1 as const }));
  const R = Math.min(...turns.map((u) => u.r));
  const f = R / tpl.R;
  // A bigger turn of the same kind keeps its character: nearly the same speed through it.
  const grip = road
    ? tpl.grip
    : clamp(
        (tpl.grip / Math.pow(f, 0.6)) * (1 + (track.banking - tpl.banking) * CHASE.gripPerDegree),
        tpl.grip * CHASE.gripFloor,
        tpl.grip * CHASE.gripCeil,
      ) *
      // A slower series' car has less grip too, or it would never have to lift for a turn.
      (track.kind === 'superspeedway'
        ? 1
        : Math.pow(
            power,
            track.kind === 'short' ? CHASE.powerGrip.short : CHASE.powerGrip.speedway,
          ));
  const heights = ELEVATION[track.id];
  const hill =
    heights && track.shape
      ? hillProfile(heights, pieces(track.shape).length, path.length, CHASE.hills.scale)
      : null;
  let swept = 0;
  for (const p of path.pieces) if (p.kind === 'arc') swept += (p.dir * p.len) / p.r;
  // Real banking by turn where the track has it, else the track's banking in every turn.
  const straightBank = road ? 0 : (track.banks?.straight ?? tpl.straightBank);
  const turnBank = road ? 0 : Math.max(straightBank + 2, track.banking);
  const turnBanks = turns.map((_, i) =>
    road ? 0 : Math.max(straightBank + 2, track.banks?.turns?.[i] ?? track.banking),
  );
  const W = tpl.W * (track.width ?? 1);
  // A wall groove: the quick way round is up by the wall in every turn.
  const wall = !road && !tpl.pack && !!track.wallGroove;
  // How wide the part of the track the setup's grip spreads over is (limits(): wall to apron edge).
  const range = W / 2 - 1.15 - (-W / 2 + 1.3);
  return {
    ...tpl,
    W,
    id: track.id,
    name: track.name,
    R,
    grip: wall ? grip * (track.kind === 'short' ? CHASE.wall.shortGrip : CHASE.wall.grip) : grip,
    vmax: tpl.vmax * power,
    a0: tpl.a0 * power,
    mph: track.mph,
    bank: [straightBank, road ? 0 : Math.max(turnBank, ...turnBanks)],
    turnBanks,
    doglegBank: road ? 0 : (track.banks?.dogleg ?? straightBank),
    gripBank: turnBank,
    wall,
    first: { rows: 0, look: CHASE.firstLap.look, ...CHASE.firstLap.tracks[track.id] },
    ...(wall
      ? { high: ((track.kind === 'short' ? CHASE.wall.shortGain : CHASE.wall.gain) * R) / range }
      : {}),
    highPow: wall ? CHASE.wall.pow : 1,
    path,
    turns,
    road,
    out: swept >= 0 ? 1 : -1,
    len: path.length,
    // The line sits halfway down the frontstretch (at a tri-oval's dogleg).
    sf: (turns[0]?.s0 ?? 0) * (track.startAt ?? 0.5),
    o: W / 2,
    hill,
  };
}
function stadium(L: number, r: number): Corner[] {
  return [
    { x: -L / 2 - r, y: -r, r },
    { x: L / 2 + r, y: -r, r },
    { x: L / 2 + r, y: r, r },
    { x: -L / 2 - r, y: r, r },
  ];
}

const lapCache = new Map<string, number>();
/**
 * About how long a green lap takes, for turning minutes into laps: a car alone
 * at the turns' speeds, braking and pulling away between them.
 */
export function chaseLapSeconds(track: Track, power = 1): number {
  const key = `${track.id}|${power}|${track.miles}`;
  const hit = lapCache.get(key);
  if (hit !== undefined) return hit;
  const t = chaseTrack(track, power);
  if (t.road || (CHASE.oval.line && !t.pack)) {
    const lap = roadLine(t).lap * (t.road ? CHASE.road.lapOver : CHASE.oval.lapOver);
    lapCache.set(key, lap);
    return lap;
  }
  const step = 2;
  const n = Math.ceil(t.len / step);
  const ds = t.len / n;
  const v: number[] = [];
  for (let i = 0; i < n; i++) {
    const ti = turnInfo(t, (i + 0.5) * ds);
    v.push(ti.u >= 0 ? Math.min(t.vmax, t.cornerK * Math.sqrt(t.grip * (ti.r + 3.5))) : t.vmax);
  }
  // Twice round, so the lap joins up: slow for the turn ahead, then pull away from the one behind.
  for (let k = 2 * n - 1; k >= 0; k--) {
    const a = v[k % n] ?? 0;
    const b = v[(k + 1) % n] ?? 0;
    v[k % n] = Math.min(a, Math.sqrt(b * b + 2 * 7.5 * ds));
  }
  for (let k = 0; k < 2 * n; k++) {
    const a = v[k % n] ?? 0;
    const pull = t.a0 * Math.max(0.05, 1 - (a / t.vmax) ** 2);
    v[(k + 1) % n] = Math.min(v[(k + 1) % n] ?? 0, Math.sqrt(a * a + 2 * pull * ds));
  }
  let secs = 0;
  for (const x of v) secs += ds / Math.max(x, 1);
  const out = secs;
  lapCache.set(key, out);
  return out;
}

const lineCache = new Map<string, RaceLine>();
const lineOf = new WeakMap<ChaseTrack, RaceLine>();
/** A track's racing line (see line.ts), worked out once per track and car class: road courses, and ovals that aren't pack tracks. */
export function roadLine(t: ChaseTrack): RaceLine {
  // Asked for many times a tick: the track object itself is the quick way in.
  const known = lineOf.get(t);
  if (known) return known;
  const key = `${t.id}|${t.len}|${t.grip}|${t.vmax}|${t.a0}|${t.cornerK}|${t.hill ? `${CHASE.hills.scale}/${CHASE.hills.feel}` : 0}`;
  let line = lineCache.get(key);
  if (!line) {
    const lim = limits(t);
    line = raceLine({
      path: t.path,
      len: t.len,
      half: t.road ? t.o - CHASE.road.edge : lim.hi - CHASE.oval.edge,
      inside: t.road
        ? t.o - CHASE.road.edge
        : t.wall
          ? CHASE.wall.band - (lim.hi - CHASE.oval.edge)
          : -lim.loTrack,
      grip: t.grip,
      gripAt: (s, d) => bankGrip(t, s) * (t.wall ? highGrip(t, d) : 1),
      use: t.cornerK * t.cornerK,
      vmax: t.vmax,
      a0: t.a0,
      brake: t.road ? CHASE.road.planBrake : CHASE.oval.planBrake,
      hill: t.hill,
      gravity: CHASE.hills.gravity,
      feel: CHASE.hills.feel,
      loadMin: CHASE.hills.loadMin,
      loadMax: CHASE.hills.loadMax,
    });
    lineCache.set(key, line);
  }
  lineOf.set(t, line);
  return line;
}

export function norm(t: ChaseTrack, s: number): number {
  s %= t.len;
  return s < 0 ? s + t.len : s;
}
/** The direction of travel at `s`. The lap runs counterclockwise from the start of the frontstretch. */
export function tangent(t: ChaseTrack, s: number): number {
  s = norm(t, s);
  const p = pieceAt(t.path, s);
  return p.kind === 'straight' ? p.dir : p.a0 + p.dir * ((s - p.s0) / p.r + Math.PI / 2);
}
/** x/y of the point `d` outside the centerline at `s`. */
export function pos(t: ChaseTrack, s: number, d: number): { x: number; y: number } {
  const [x, y] = pathPos(t.path, s, d);
  return { x, y };
}
/** Where a point is on the track: distance round the lap and how far outside the centerline. */
export function toTrack(t: ChaseTrack, x: number, y: number): { s: number; d: number } {
  let best = Infinity;
  let s = 0;
  let d = 0;
  for (const p of t.path.pieces) {
    let u: number;
    let off: number;
    if (p.kind === 'straight') {
      const c = Math.cos(p.dir);
      const sn = Math.sin(p.dir);
      u = (x - p.x) * c + (y - p.y) * sn;
      off = (x - p.x) * sn - (y - p.y) * c;
    } else {
      let a = p.dir * (Math.atan2(y - p.cy, x - p.cx) - p.a0);
      a -= Math.floor(a / (2 * Math.PI)) * 2 * Math.PI;
      // Just before the arc counts as before it, not most of a circle on.
      if (a > Math.PI + p.len / p.r / 2) a -= 2 * Math.PI;
      u = a * p.r;
      off = p.dir * (Math.hypot(x - p.cx, y - p.cy) - p.r);
    }
    // A point off either end of a piece belongs to a neighbor; the overshoot keeps the choice stable.
    const past = u < 0 ? -u : u > p.len ? u - p.len : 0;
    const score = Math.abs(off) + past * 4;
    if (score < best) {
      best = score;
      s = p.s0 + clamp(u, 0, p.len);
      d = off;
    }
  }
  return { s, d };
}
export interface TurnInfo {
  /** How far through a turn (0 to 1), or -1 between turns. */
  u: number;
  /** Between turns: the distance to the next one, and since the last. */
  dist: number;
  since: number;
  /** This turn's (or the next one's) radius, length and direction (1 left, -1 right). */
  r: number;
  len: number;
  dir: 1 | -1;
  /** Between turns: the direction of the turn behind. */
  from: 1 | -1;
}
export function turnInfo(t: ChaseTrack, s: number): TurnInfo {
  s = norm(t, s);
  const n = t.turns.length;
  for (let i = 0; i <= n; i++) {
    const u = t.turns[i % n];
    if (!u) break;
    const s0 = i === n ? u.s0 + t.len : u.s0;
    if (i < n && s >= u.s0 && s < u.s1)
      return {
        u: (s - u.s0) / (u.s1 - u.s0),
        dist: 0,
        since: 0,
        r: u.r,
        len: u.s1 - u.s0,
        dir: u.dir,
        from: u.dir,
      };
    if (s < s0) {
      const before = t.turns[(i + n - 1) % n];
      return {
        u: -1,
        dist: s0 - s,
        since: before ? norm(t, s - before.s1) : s,
        r: u.r,
        len: u.s1 - u.s0,
        dir: u.dir,
        from: before?.dir ?? u.dir,
      };
    }
  }
  return { u: -1, dist: 1e9, since: 1e9, r: t.R, len: 0, dir: 1, from: 1 };
}
export function limits(t: ChaseTrack): { lo: number; hi: number; loTrack: number } {
  if (t.road) return { lo: -t.o + 1.15, hi: t.o - 1.15, loTrack: -t.o + 1.15 };
  return { lo: -t.o - t.apron + 1.3, hi: t.o - 1.15, loTrack: -t.o + 1.3 };
}
/**
 * The line a good driver runs: wide on the way in and out, down to the inside
 * mid-turn. `lane` moves it out from there. For a right turn it is the mirror.
 */
export function lineD(t: ChaseTrack, s: number, lane: number): number {
  const lim = limits(t);
  if (t.road) return sample(roadLine(t), roadLine(t).d, norm(t, s)) * (1 - 0.25 * lane);
  const ti = turnInfo(t, s);
  if (t.pack) return clamp(lim.loTrack + 0.6 + lane * 3.3, lim.loTrack, lim.hi);
  if (CHASE.oval.line) {
    // The worked-out line; a lane out from it runs the same shape squeezed toward the wall.
    const range = lim.hi - CHASE.oval.edge - lim.loTrack;
    const w = Math.min(lane * 2.6, range - 1);
    const on = sample(roadLine(t), roadLine(t).d, norm(t, s)) - lim.loTrack;
    return clamp(lim.loTrack + w + (on * (range - w)) / range, lim.loTrack, lim.hi);
  }
  const wide = t.W * 0.12 + lane * 2.6;
  // Where the wide line sits for a left turn and for a right one.
  const side = (dir: 1 | -1, q: number) =>
    dir > 0 ? clamp(q, lim.loTrack, lim.hi) : clamp(-q, lim.loTrack, lim.hi);
  if (ti.u >= 0) {
    const low = (ti.dir > 0 ? lim.loTrack : -lim.hi) + 0.3 + lane * 2.6;
    return side(ti.dir, wide + (low - wide) * Math.pow(Math.sin(Math.PI * ti.u), 0.9));
  }
  if (ti.from === ti.dir) return side(ti.dir, wide);
  // Between a left and a right: cross the track on the way.
  const k = ti.since / Math.max(1, ti.since + ti.dist);
  const e = k * k * (3 - 2 * k);
  return side(ti.from, wide) * (1 - e) + side(ti.dir, wide) * e;
}

function gap(t: ChaseTrack, from: ChaseCar, to: ChaseCar): number {
  const ds = to.prog - from.prog;
  return ds - Math.round(ds / t.len) * t.len;
}

/**
 * Spot `k` of the rolling double-file grid. The front row sits far enough back
 * that the countdown at pace speed brings it to the green just short of the
 * start/finish line, not past it.
 */
function gridSpot(t: ChaseTrack, k: number): { s: number; d: number } {
  const roll = t.vmax * CHASE.paceSpeed * CHASE.countdown + CHASE.greenShort;
  return { s: t.sf - roll - Math.floor(k / 2) * 8.5, d: k % 2 === 0 ? -2.2 : 2.2 };
}

/** A driving style from one seeded draw, for a field without a roster. */
function drawStyle(u: number): DriverStyle {
  return u < 0.45 ? 'clean' : u < 0.7 ? 'aggressive' : u < 0.85 ? 'blocker' : 'rookie';
}
/** How easily a driver cracks with a car on their bumper: 1 is a clean 3-star driver. */
export function shakiness(stars: number, style: DriverStyle): number {
  const P = CHASE.pressure;
  return clamp(1 - (stars - 3) * P.perStar, 0.2, 2) * P.styles[style];
}
/**
 * How much of a first lap it still is, 1 at the green to 0: a full lap after the start, less after
 * a restart. The field is bunched up and everyone goes for the spots.
 */
export function firstLap(race: ChaseRace): number {
  const F = CHASE.firstLap;
  if (!race.green || race.t.pack || race.t.road) return 0;
  const laps = ((race.time - race.greenTime) * race.t.vmax * race.t.lapPace) / race.t.len;
  const full = race.stats.cautions > 0 ? F.restart : F.start;
  return clamp(1 - (laps - full) / F.fade, 0, 1);
}
/** Where a car set up at `step` likes to run: lanes out from the racing line. */
function laneFor(step: number, u: number): number {
  const L = CHASE.setup;
  return clamp(L.lane + step * L.lanePerStep + (u - 0.5) * L.laneSpread, 0, L.laneMax);
}
/**
 * What the setup does to grip where the car is running: more on the side it
 * was built for, less on the other, by how well the crew chief did it.
 */
/** The track's own grip `d` across (more banking, so more grip, the further up from the bottom), × `grip`. */
export function highGrip(t: ChaseTrack, d: number): number {
  if (t.pack || t.road) return 1;
  const lim = limits(t);
  const range = lim.hi - lim.loTrack;
  return 1 + ((t.high * range) / t.R) * Math.pow(clamp((d - lim.loTrack) / range, 0, 1), t.highPow);
}
/**
 * The grip the racing line was planned on at `s`, × `grip`: the turn's banking and, on a wall-groove
 * track, the grip up where the line runs. A car's grip over this scales the line's speeds.
 */
function planGrip(t: ChaseTrack, s: number): number {
  return (
    bankGrip(t, s) * (t.wall ? highGrip(t, sample(roadLine(t), roadLine(t).d, norm(t, s))) : 1)
  );
}

export function setupGrip(t: ChaseTrack, c: ChaseCar): number {
  if (t.pack || t.road) return 1;
  const lim = limits(t);
  const range = lim.hi - lim.loTrack;
  const up = clamp((c.d - (lim.loTrack + lim.hi) / 2) / (range / 2), -1, 1);
  return highGrip(t, c.d) * setupGripAt(c.setup, c.setupQ, up);
}

/**
 * Grip × from a setup `step` (-2 low to 2 high) and the crew chief's `quality` (0 to 1) at `up`
 * across the track (-1 the bottom, 0 the middle, 1 the wall): more on the side it was built for,
 * less on the other, by how well the chief did it.
 */
export function setupGripAt(step: number, quality: number, up: number): number {
  const L = CHASE.setup;
  const m = (step / 2) * clamp(up, -1, 1);
  return m >= 0
    ? 1 + L.gain * (0.5 + 0.5 * quality) * m
    : 1 + (L.gain * 0.5 + L.loss * (1 - quality)) * m;
}

/** How much a setup miss costs, 0 (none) to 1 (the worst car): (rounds / reach)^2. */
export function balanceCost(balance: number | null | undefined): number {
  if (balance === null || balance === undefined) return 0;
  return Math.min(1, (balance / CHASE.balance.reach) ** 2);
}

/** Grip × from a car's setup miss (`balance`, rounds; none: 1). */
export function balanceGrip(balance: number | null | undefined): number {
  return 1 - CHASE.balance.grip * balanceCost(balance);
}
/** Top speed × from a car's setup miss. */
export function balanceSpeed(balance: number | null | undefined): number {
  return 1 - CHASE.balance.speed * balanceCost(balance);
}

export function createChaseRace(setup: ChaseSetup): ChaseRace {
  const t = setup.track;
  const r = rng(setup.seed);
  const paceV = t.vmax * CHASE.paceSpeed;
  const cars: ChaseCar[] = setup.entries.map((e, i) => {
    const g = gridSpot(t, i);
    const p = pos(t, g.s, g.d);
    const player = i === setup.playerSlot;
    // The car's setup and the driver's style: yours as picked, the field's from the seed.
    const lined = !t.pack && !t.road;
    const step = !lined
      ? 0
      : player
        ? clamp(Math.round(setup.setup?.step ?? 0), -2, 2)
        : Math.floor(r() * 5) - 2;
    const style = e.style ?? drawStyle(r());
    const S = CHASE.styles[style];
    const skill = player ? e.skill : Math.min(CHASE.skillCap, e.skill + (r() - 0.5) * 0.012);
    return {
      i,
      num: e.num,
      player,
      x: p.x,
      y: p.y,
      h: tangent(t, g.s),
      vx: paceV * Math.cos(tangent(t, g.s)),
      vy: paceV * Math.sin(tangent(t, g.s)),
      v: paceV,
      w: 0,
      yaw: 0,
      s: norm(t, g.s),
      d: g.d,
      dRate: 0,
      keep: g.d,
      prog: g.s - t.sf,
      lap: 0,
      slip: 0,
      spin: false,
      gas: 1,
      brake: 0,
      dT: g.d,
      gridD: g.d,
      draft: 0,
      draftBy: -1,
      pushed: 0,
      damage: 0,
      wallT: 0,
      onGrass: false,
      done: false,
      place: i + 1,
      finishTime: 0,
      skill,
      pace: player ? (setup.car?.speed ?? 1) : e.pace + (r() - 0.5) * 0.004,
      gripMul: player ? (setup.car?.grip ?? 1) : (e.grip ?? 1),
      balance: e.balance ?? null,
      damageMul: player ? (setup.car?.damage ?? 1) : 1,
      hurtK: player ? (setup.hurt ?? 1) : 1,
      lane: t.pack ? i % 2 : t.road ? r() * 0.15 : laneFor(step, r()),
      passD: null,
      passO: null,
      passT: 0,
      stuck: 0,
      content: 0,
      lastPlace: i + 1,
      passGap: 0,
      bold: clamp(S.bold[0] + r() * (S.bold[1] - S.bold[0]), 0, 1),
      setup: step,
      setupQ: player ? (setup.setup?.quality ?? 0) : CHASE.setup.aiQuality,
      style,
      room: S.room,
      late: S.late,
      wobble: S.wobble,
      skill0: skill,
      shaky: shakiness(e.stars ?? 3, style),
      pressed: 0,
      errT: 0,
      lineAt: -1,
      draftN: 0,
      pushN: 0,
      best: 0,
      lapSum: 0,
      lapN: 0,
    };
  });
  const player = cars[setup.playerSlot];
  if (!player) throw new Error('chase race: no car in the player slot');
  return {
    t,
    n: cars.length,
    laps: setup.laps,
    time: 0,
    tick: 0,
    green: false,
    greenAt: CHASE.countdown,
    startAt: CHASE.countdown,
    greenTime: 0,
    caution: 0,
    cautions: setup.cautions ?? true,
    cars,
    order: cars.slice(),
    player,
    events: [],
    finished: 0,
    over: false,
    rand: r,
    stats: {
      passes: 0,
      lapsLed: 0,
      leaders: [],
      contacts: 0,
      hits: [],
      wrecked: [],
      draftSeconds: 0,
      bestLap: 0,
      lastLap: 0,
      laps: [],
      fieldBest: 0,
      cautions: 0,
      restartGains: 0,
    },
    lastPlace: setup.playerSlot + 1,
    restartFrom: -1,
    touched: new Map(),
    trace: newTrace(t, cars.length),
    outAt: setup.outAt ?? Infinity,
    out: false,
    cautionAdjust: 0,
    adjusted: 0,
    feelLap: Infinity,
  };
}

function gripOf(t: ChaseTrack, c: ChaseCar): number {
  return (
    t.grip *
    bankGrip(t, c.s) *
    c.gripMul *
    balanceGrip(c.balance) *
    setupGrip(t, c) *
    (1 - CHASE.dirtyAir * c.draft * (t.pack ? 0.3 : 1)) *
    (1 - CHASE.damageGrip * c.damage * c.hurtK)
  );
}

function sideFree(race: ChaseRace, c: ChaseCar, d: number): boolean {
  for (const o of race.cars) {
    if (o === c) continue;
    const ds = gap(race.t, c, o);
    if (ds > -7 && ds < 12 && Math.abs(o.d - d) < 2.3) return false;
  }
  return true;
}

/**
 * Where a car runs while the field still holds the two rows it took the green in, given where its
 * own line is: the inside row keeps to the inside half, the outside row a lane up from it.
 */
function rowD(t: ChaseTrack, c: ChaseCar, line: number): number {
  const F = CHASE.firstLap;
  const inside = Math.min(line, F.rowAt * t.o);
  return c.gridD < 0 ? inside : Math.max(line, inside + F.rowGap);
}

/** The AI driver: where across the track to aim, and the pedals. Also the test bot in your car. */
export function drive(race: ChaseRace, c: ChaseCar): { dT: number; gas: number; brake: number } {
  const t = race.t;
  if (t.road) return driveRoad(race, c);
  const lim = limits(t);
  const ti = turnInfo(t, c.s);
  const ahead = c.s + 6 + c.v * 0.3;
  // Not the test driver in your car: it stays the yardstick the balance table is measured with.
  const fresh = c.player ? 0 : firstLap(race);
  const O = CHASE.firstLap;
  const rows = fresh * t.first.rows;
  const lineAt = (s: number) => {
    const line = lineD(t, s, c.lane);
    return rows > 0 ? line + (rowD(t, c, line) - line) * rows : line;
  };
  let dT = lineAt(ahead);
  let gas = 1;
  let brake = 0;
  if (!race.green) return { dT: c.gridD, gas: c.v < t.vmax * CHASE.paceSpeed ? 1 : 0, brake: 0 };
  // Traffic: the nearest car ahead on my line.
  const P = CHASE.pack;
  let front: ChaseCar | null = null;
  let frontGap = 1e9;
  for (const o of race.cars) {
    if (o === c) continue;
    const ds = gap(t, c, o);
    if (ds > 0 && ds < (t.pack ? P.seek : 40) && Math.abs(o.d - c.d) < 2.3 && ds < frontGap) {
      front = o;
      frontGap = ds;
    }
  }
  if (c.passT > 0) c.passT -= DT;
  else c.passD = null;
  if (front && frontGap < CHASE.carLength + 14) c.stuck += DT;
  else c.stuck = 0;
  // Pack tracks: nobody's content to ride in line. Time without gaining a spot, and the last laps,
  // make a driver go looking for a run (Nolan, Dec 18: "we want the AI cars to try and win the races").
  let urge = 1;
  if (t.pack) {
    if (c.place < c.lastPlace) c.content = 0;
    else c.content += DT;
    c.lastPlace = c.place;
    const toGo = race.laps - Math.floor(c.prog / t.len);
    if (c.content > P.content) urge += P.restless;
    if (toGo <= P.lateLaps) urge += P.late;
  }
  const F = CHASE.fight;
  // The first lap: close up, no hanging back, and into any gap that opens.
  if (front) {
    const room = frontGap - CHASE.carLength;
    const closing = c.v - front.v;
    // Stuck behind a car for a while (its dirty air): have a look anyway, the way a racer does.
    const fedUp = !t.pack && c.stuck > CHASE.stuck;
    // In a pack a car with a pusher on its bumper stays in line unless it has a real run.
    const run = t.pack ? (c.pushed > 0.5 ? P.runPushed : P.run) : 0;
    // Off the pack tracks, a run down a straight: close enough and closing, or about to lift for it.
    const straight = !t.pack && ti.u < 0 && ti.dist > F.straight;
    const want0 = 1.5 * c.room * (1 - O.close * fresh) + Math.max(0, closing) * 0.9;
    const slingshot =
      straight &&
      ((room < F.reach * (0.6 + 0.8 * c.bold) + closing && closing > F.closing) ||
        (room < want0 && race.rand() < F.lift * DT * c.bold));
    // On the first lap a gap is there to be taken, straight or turn; and a driver who has missed
    // the corner is passed wherever he is.
    const gapThere =
      fresh > 0 && room < t.first.look && race.rand() < O.dive * DT * fresh * (0.5 + c.bold);
    // Off the pack tracks a look starts close: a run on a straight, a late lunge, or fed up behind it.
    const look = t.pack
      ? room < 10 + Math.max(0, closing) * 2 && (closing > 0.15 || front.spin)
      : slingshot ||
        gapThere ||
        front.spin ||
        (front.errT > 0 && room < 10) ||
        (room < F.lunge && closing > F.lungeClosing) ||
        (room < F.reach && fedUp);
    if ((!t.pack || (closing > run && room > P.locked) || front.spin) && look && c.passD === null) {
      const inD = front.d - 2.7 * ti.dir;
      const outD = front.d + 2.7 * ti.dir;
      // Each side only has its own edge to mind.
      const fits = (d: number, toLeft: boolean) => (toLeft ? d >= lim.loTrack - 0.2 : d <= lim.hi);
      const inOk = fits(inD, ti.dir > 0) && sideFree(race, c, inD);
      const outOk = fits(outD, ti.dir < 0) && sideFree(race, c, outD);
      const preferIn = ti.u < 0.5;
      const pick = inOk && (preferIn || !outOk) ? inD : outOk ? outD : inOk ? inD : null;
      // In a pack the default is to tuck in and push; pulling out is the exception.
      const slow = front.v < t.vmax * P.slow;
      const rate = t.pack && !slow ? P.pull * DT * c.bold * urge : 0.08 * c.bold;
      if (pick !== null && (!t.pack || race.rand() < rate + (front.spin ? 1 : 0))) {
        c.passD = pick - front.d;
        c.passO = front;
        c.passT = t.pack ? 3 : F.time;
        c.passGap = frontGap;
      }
    }
    if (
      t.pack &&
      c.passD === null &&
      room < P.locked &&
      c.pushed > 0.5 &&
      front.draft < 0.2 &&
      race.rand() < P.breakaway * DT * c.bold * urge
    ) {
      // Second in line with a pusher behind and only the leader ahead: pull out and take the line along.
      const up = front.d + 2.7;
      const down = front.d - 2.7;
      const pick =
        up <= lim.hi && sideFree(race, c, up)
          ? up
          : down >= lim.loTrack && sideFree(race, c, down)
            ? down
            : null;
      if (pick !== null) {
        c.passD = pick - front.d;
        c.passO = front;
        c.passT = 5;
      }
    }
    if (c.passD === null && t.pack) {
      // Bump drafting: line up square on the bumper ahead and stay in the gas; lift only to arrive gently.
      if (room < P.tuck) dT = clamp(front.d, lim.loTrack, lim.hi);
      if (closing > P.arrive && room < closing * P.arriveRoom) gas = 0;
    } else if (c.passD === null) {
      // Into a turn behind a car: drop back out of its dirty air and get a run off the turn.
      const hang = !t.pack && (ti.u >= 0 || ti.dist < F.hangFrom) ? F.hang * (1 - fresh) : 0;
      const want = Math.max(want0, hang);
      if (fresh > 0) {
        // On the first lap he stays with the car ahead: a smooth match of its speed on the bumper,
        // where a jab at the brakes would stack up everyone behind.
        const over = closing - clamp((room - O.bumper) * O.follow, -1, 6);
        if (over > 0) gas = clamp(1 - over, 0, 1);
        if (over > 1) brake = clamp((over - 1) / 3, 0, 1);
      } else if (room < want) {
        gas = 0;
        if (closing > 0.8 && room < 1 + closing * 1.3) brake = 0.8;
      }
    }
  }
  if (t.pack && c.passD === null && !front) {
    // Out in the air alone: find a bumper. The nearest car ahead with nobody behind it, a lane or two over.
    let best: ChaseCar | null = null;
    let bestCost = 1e9;
    let beside: ChaseCar | null = null;
    for (const o of race.cars) {
      if (o === c || o.spin) continue;
      const ds = gap(t, c, o);
      const dd = Math.abs(o.d - c.d);
      // A car door to door with its nose ahead of mine.
      if (
        ds > 0.5 &&
        ds <= CHASE.carLength + 0.5 &&
        dd < P.seekWide &&
        (!beside || ds > gap(t, c, beside))
      )
        beside = o;
      if (ds <= CHASE.carLength || ds > P.seek || dd > P.seekWide) continue;
      const cost = ds + 3 * dd;
      if (cost >= bestCost) continue;
      let taken = false;
      for (const x of race.cars) {
        if (x === c || x === o) continue;
        const back = gap(t, x, o);
        if (back > 0 && back < CHASE.carLength + 6 && Math.abs(x.d - o.d) < 1.6) {
          taken = true;
          break;
        }
      }
      if (taken) continue;
      best = o;
      bestCost = cost;
    }
    if (best) dT = clamp(best.d, lim.loTrack, lim.hi);
    else if (beside && c.draft < 0.2 && c.pushed < 0.3) {
      // Side by side with nobody to draft and nobody pushing: breathe, drop in behind and push instead.
      gas = 0;
      dT = clamp(beside.d, lim.loTrack, lim.hi);
    }
  }
  if (c.passD !== null && c.passO) {
    const ds = gap(t, c, c.passO);
    // A pass that isn't gaining is given up: back in line behind, and wait before the next look
    // (Dec 16: cars spent half the race beside the car ahead on the slow lane, and fell back).
    const going = !t.pack && c.passT < F.time - F.give && ds > c.passGap + F.lose;
    if (ds < -8 || ds > 45 || going) {
      c.passD = null;
      c.passT = 0;
      if (going) c.stuck = -CHASE.stuck;
    } else dT = clamp(c.passO.d + c.passD, lim.loTrack, lim.hi);
  }
  // A blocker moves over on a car coming up behind and to one side; on the first lap, so does a bold driver.
  const covers = c.style === 'blocker' || (fresh > 0.5 && c.bold > O.coverBold);
  if (covers && c.passD === null && !t.pack) {
    for (const o of race.cars) {
      if (o === c) continue;
      const ds = gap(t, c, o);
      const side = o.d - c.d;
      if (ds < -4 && ds > -14 && o.v - c.v > 0.3 && Math.abs(side) > 0.8 && Math.abs(side) < 3.6) {
        dT = clamp(dT + Math.sign(side) * CHASE.blockMove, lim.loTrack, lim.hi);
        break;
      }
    }
  }
  // Closing too fast on a slower car in front, mid-pass or not: get on the brakes in time.
  if (front && !t.pack) {
    const closing = c.v - front.v;
    const room = frontGap - CHASE.carLength;
    if (closing > 1 && room < 0.4 + closing * 0.15 + (closing * closing) / (2 * CHASE.brake)) {
      gas = 0;
      brake = clamp(closing / 4, 0.4, 1);
    }
  }
  // Missed the corner: too hot, up the track and off the bottom until he gathers it up. Where the
  // groove is by the wall he slips down off it instead.
  if (c.errT > 0 && !t.pack) dT += CHASE.pressure.wide * (t.wall ? -1 : 1) * ti.dir;
  // Never turn into a car that's alongside. In a pack a car on my bumper isn't alongside: hold the line for it.
  const lap = t.pack ? CHASE.carLength - P.overlap : 5.8;
  let leaning = false;
  for (const o of race.cars) {
    if (o === c) continue;
    const ds = gap(t, c, o);
    if (Math.abs(ds) < lap) {
      if (o.d > c.d && dT > o.d - 2.45) dT = Math.min(dT, o.d - 2.45);
      else if (o.d <= c.d && dT < o.d + 2.45) dT = Math.max(dT, o.d + 2.45);
      // Door to door and touching with its nose ahead: give it up and drop in behind, rather
      // than lean on it lap after lap (Dec 16, the playtest critic: both cars bled speed).
      // A car that's racing it for the spot holds its ground.
      if (
        !t.pack &&
        fresh < 0.5 &&
        ds > 0.3 &&
        Math.abs(o.d - c.d) < CHASE.leanGap &&
        c.passO !== o
      )
        leaning = true;
    }
  }
  const offLine = c.passD !== null || Math.abs(dT - lineAt(ahead)) > 0.4;
  dT = clamp(dT, lim.loTrack - 0.5, lim.hi - (offLine ? 0.8 : 0));
  if (CHASE.oval.line && !t.pack) {
    // The speed the line carries, looking down the road; a little less off it.
    const L = roadLine(t);
    const off = Math.abs(c.d - lineAt(c.s));
    // A lane out from the line is a wider arc, and a wider arc carries more speed.
    const k = sample(L, L.k, c.s);
    const wider = Math.sqrt(1 + clamp((c.d - sample(L, L.d, c.s)) * k, -0.2, 0.4));
    const f =
      c.skill *
      wider *
      Math.sqrt(gripOf(t, c) / (t.grip * planGrip(t, c.s))) *
      (1 -
        CHASE.oval.offLine *
          (c.passD !== null || fresh > 0.5 ? F.offLine : 1) *
          clamp(off - 0.7, 0, 6)) *
      (c.errT > 0 ? 1 - CHASE.pressure.cost : 1);
    const decel = CHASE.oval.planBrake * c.late;
    const { target, far } = lineSpeed(L, c, f, decel);
    const p = linePedals(c.v - target, far, decel);
    gas = Math.min(gas, p.gas);
    brake = Math.max(brake, p.brake);
    // Drifting out toward the wall off the line: breathe it.
    if (off > CHASE.road.breathe && c.dRate > 0.4 && c.d + c.dRate * 0.9 > lim.hi) gas = 0;
    if (leaning) gas = Math.min(gas, 0.3);
    return { dT, gas, brake };
  }
  // Corner speed: what the tires hold on this arc, times the driver's skill.
  const dC = (ti.u >= 0 ? c.d : dT) * ti.dir;
  const speedFor = (r: number, out: number) =>
    c.skill *
    t.cornerK *
    Math.sqrt(gripOf(t, c) * (r + Math.min(out, lim.hi) + (t.pack || offLine ? 0 : 3.5)));
  const vc = speedFor(ti.r, dC);
  if (ti.u >= 0) {
    if (ti.u < 0.62) {
      if (c.v > vc + 2.5) brake = Math.max(brake, 0.7);
      else if (c.v > vc) gas = 0;
    }
  } else if (c.v > vc) {
    const need = (c.v * c.v - vc * vc) / (2 * 7.5);
    if (ti.dist < need + 2) {
      gas = 0;
      brake = Math.max(brake, c.v - vc > 2 ? 0.85 : 0);
    }
  }
  // Drifting out toward the wall off the corner: breathe it.
  if (c.dRate > 0.4 && c.d + c.dRate * 0.9 > lim.hi) gas = 0;
  if (leaning) gas = Math.min(gas, 0.3);
  return { dT, gas, brake };
}

/** The fastest a car can be going now and still make the line's speeds down the road, braking at `decel`; `far` is how far off the place that sets it is. */
function lineSpeed(
  L: RaceLine,
  c: ChaseCar,
  f: number,
  decel: number,
): { target: number; far: number } {
  let target = 1e9;
  let far = 0;
  const i0 = indexAt(L, c.s);
  const reach = Math.min(64, Math.ceil((c.v * c.v) / (2 * decel) / L.ds) + 3);
  const u0 = c.s / L.ds - Math.floor(c.s / L.ds);
  for (let j = 0; j <= reach; j++) {
    const x = Math.max(0, (j - u0) * L.ds);
    const vj = f * (L.vc[(i0 + j) % L.n] ?? 1e9);
    const now = Math.sqrt(vj * vj + 2 * decel * x);
    if (now < target) {
      target = now;
      far = x;
    }
  }
  return { target, far };
}
/** Eased pedals for being `e` over the line's speed. */
function linePedals(e: number, far: number, decel: number): { gas: number; brake: number } {
  // Braking for a corner down the road: squeeze on as the speed nears the curve, then hold it.
  if (far > 1)
    return {
      brake: clamp((decel / CHASE.brake) * clamp(e + 1, 0, 1) + 0.4 * Math.max(e, 0), 0, 1),
      gas: clamp(-(e + 1) * 1.2, 0, 1),
    };
  return { gas: clamp(-e * 1.2, 0, 1), brake: clamp(e * 0.4, 0, 1) };
}

/**
 * The road course driver. It follows the racing line (line.ts) at the speed
 * the tires carry it, looking down the road to brake in time and easing on and
 * off the pedals. In traffic it runs nose to tail through the turns, and
 * passes where road racers do: out of the draft down a straight, to the inside
 * of the next slow corner, braking later than the car it is passing.
 */
function driveRoad(race: ChaseRace, c: ChaseCar): { dT: number; gas: number; brake: number } {
  const t = race.t;
  const R = CHASE.road;
  const L = roadLine(t);
  const edge = t.o - R.edge;
  if (!race.green) return { dT: c.gridD, gas: c.v < t.vmax * CHASE.paceSpeed ? 1 : 0, brake: 0 };
  const ahead = c.s + 6 + c.v * 0.3;
  const base = lineD(t, ahead, c.lane);
  let dT = base;
  const i0 = indexAt(L, c.s);
  const apexDist = L.apexDist[i0] ?? 1e9;
  const inside = L.apexSide[i0] ?? 1;
  const onStraight = (L.vc[i0] ?? 0) > t.vmax * 1.15;
  // Traffic: the nearest car ahead on my piece of road, and the nearest one behind.
  let front: ChaseCar | null = null;
  let frontGap = 1e9;
  let backGap = 1e9;
  for (const o of race.cars) {
    if (o === c) continue;
    const ds = gap(t, c, o);
    if (ds > 0 && ds < 45 && Math.abs(o.d - c.d) < 2.3 && ds < frontGap) {
      front = o;
      frontGap = ds;
    }
    if (ds < 0 && -ds < backGap && Math.abs(o.d - c.d) < 2.6) backGap = -ds;
  }
  if (c.passT > 0) c.passT -= DT;
  else c.passD = null;
  let follow = 1e9;
  if (front && frontGap < CHASE.carLength + 14) c.stuck += DT;
  else c.stuck = 0;
  if (front) {
    const room = frontGap - CHASE.carLength;
    const closing = c.v - front.v;
    if (c.passD === null && room < R.passRoom) {
      // Pull out where there is a straight to get alongside before the braking zone,
      // or lunge from right behind when the corner is close. A wounded car is passed anywhere.
      const run = onStraight && apexDist > R.passFrom[0] && apexDist < R.passFrom[1];
      const lunge = room < 3 && apexDist > 25 && apexDist <= R.passFrom[0] && c.bold > 0.6;
      const lame =
        front.spin || front.onGrass || (front.errT > 0 && room < 6 && closing > 1) || closing > 7;
      // A run: closing on its own, or held up in the draft (lifting to stay off the bumper).
      const held = room < 5 && c.draft > 0.4 && c.gas < 0.8;
      if ((run && (closing > 0.6 || held)) || lunge || lame) {
        const inD = clamp(front.d + 2.7 * inside, -edge, edge);
        const outD = clamp(front.d - 2.7 * inside, -edge, edge);
        const inOk = Math.abs(inD - front.d) > 2.4 && sideFree(race, c, inD);
        // Round the outside only with a real run.
        const outOk =
          (closing > 1.5 || lame) && Math.abs(outD - front.d) > 2.4 && sideFree(race, c, outD);
        const pick = inOk ? inD : outOk ? outD : null;
        const eager = lame ? 1 : (lunge ? R.lungeRate : R.passRate) * c.bold;
        if (pick !== null && race.rand() < eager) {
          c.passD = pick - front.d;
          c.passO = front;
          c.passT = 9;
        }
      }
    }
    if (c.passD === null) {
      // Nose to tail: match the car ahead, a little closer on the straights for the draft.
      const want = (onStraight ? 0.8 : 1.6) * c.room + Math.max(0, closing) * 0.7;
      if (room < 14) follow = front.v + (room - want) * 0.9;
    }
  }
  let passing = false;
  if (c.passD !== null && c.passO) {
    const o = c.passO;
    const ds = gap(t, c, o);
    // Clear, dropped, or beaten to the apex: back in line.
    const beaten = apexDist > 1e8 || (!onStraight && ds > 3 && c.v < o.v);
    if (ds < -7.5 || ds > 40 || beaten || o.done) {
      c.passD = null;
      c.passT = 0;
    } else {
      passing = true;
      dT = clamp(o.d + c.passD, -edge, edge);
    }
  }
  // Missed the corner: wide of the apex.
  if (c.errT > 0) dT = clamp(dT - inside * CHASE.pressure.wide, -edge, edge);
  // Defend: with a car in my tracks down the straight, a bold driver takes the inside for the next corner.
  if (
    !passing &&
    c.bold > R.defendBold &&
    backGap < 9 &&
    onStraight &&
    apexDist > 50 &&
    apexDist < 220
  )
    dT = clamp(base + inside * R.defendMove, -edge, edge);
  // Never turn into a car that's alongside.
  for (const o of race.cars) {
    if (o === c) continue;
    if (Math.abs(gap(t, c, o)) < 5.8) {
      if (o.d > c.d && dT > o.d - 2.45) dT = Math.min(dT, o.d - 2.45);
      else if (o.d <= c.d && dT < o.d + 2.45) dT = Math.max(dT, o.d + 2.45);
    }
  }
  dT = clamp(dT, -edge - 0.3, edge + 0.3);
  // The speed the line carries, for this driver and these tires; off the line it is less.
  const off = Math.abs(c.d - sample(L, L.d, c.s));
  const f =
    c.skill *
    Math.sqrt(gripOf(t, c) / t.grip) *
    (1 - R.offLine * clamp(off - 0.7, 0, 3.5)) *
    (c.errT > 0 ? 1 - CHASE.pressure.cost : 1);
  const decel = (passing ? R.diveBrake : R.planBrake) * c.late;
  const { target, far } = lineSpeed(L, c, f, decel);
  const e = c.v - Math.min(target, follow);
  let gas: number;
  let brake: number;
  if (follow < target) {
    gas = clamp(-e * 0.9, 0, 1);
    brake = clamp((e - 0.6) * 0.5, 0, 1);
  } else ({ gas, brake } = linePedals(e, far, decel));
  // Running out of road: breathe it. On the grass: ease back on.
  // (Not on the line: tracking out to the edge there is the fast way round.)
  if (off > R.breathe) {
    if (c.dRate > 0.4 && c.d + c.dRate * 0.9 > t.o - 1.15) gas = Math.min(gas, 0.2);
    if (c.dRate < -0.4 && c.d + c.dRate * 0.9 < -t.o + 1.15) gas = Math.min(gas, 0.2);
  }
  if (c.onGrass) gas = Math.min(gas, 0.5);
  return { dT, gas, brake };
}

function stepCar(
  race: ChaseRace,
  c: ChaseCar,
  ai: { dT: number; gas: number; brake: number } | null,
  hands: ChaseInput | null,
): void {
  const t = race.t;
  const fx = Math.cos(c.h);
  const fy = Math.sin(c.h);
  const nx = -fy;
  const ny = fx;
  let vf = c.vx * fx + c.vy * fy;
  let vl = c.vx * nx + c.vy * ny;
  const H = CHASE.hills;
  // Over a crest the tires go light; in a dip they bite harder.
  const grip =
    gripOf(t, c) *
    (c.onGrass ? 0.55 : 1) *
    loadAt(t.hill, c.s, vf, H.gravity, H.feel, H.loadMin, H.loadMax);
  let gas = hands ? hands.gas : (ai?.gas ?? 0);
  let brake = hands ? hands.brake : (ai?.brake ?? 0);
  if (c.spin) {
    gas = 0;
    brake = 0.6;
  }
  c.gas = gas;
  c.brake = brake;
  if (ai) c.dT = ai.dT;
  if (!hands || c.spin) c.keep = c.d;
  // Engine, drag, brake. The draft and a push from behind thin the air.
  let vmax =
    t.vmax * c.pace * balanceSpeed(c.balance) * (1 - CHASE.damageSpeed * c.damage * c.hurtK);
  const even = t.pack
    ? race.green
      ? CHASE.pack.laneEven
      : 0
    : CHASE.firstLap.laneEven * firstLap(race);
  if (even > 0) {
    // Pack tracks, and any oval while the field is bunched up on the first lap: a higher lane is a longer way round the turns, and the banking up there pays
    // for it (Nolan, Dec 18: lane 2 was clearly slower than the bottom even in a perfect two-wide race).
    const ti = turnInfo(t, c.s);
    if (ti.u >= 0) {
      const up = c.d * ti.dir - lineD(t, c.s, 0) * ti.dir;
      if (up > 0) vmax *= 1 + (even * up) / (ti.r + lineD(t, c.s, 0) * ti.dir);
    }
  }
  if (!race.green) vmax = Math.min(vmax, t.vmax * (CHASE.paceSpeed + 0.01));
  const air = 1 - t.draft * c.draft - t.push * c.pushed;
  const q = (vf / vmax) * (vf / vmax);
  let acc = gas * t.a0 * (c.done ? 0.5 : 1) - t.a0 * q * air;
  // On the gas, speed a tow built up over the engine's own top speed carries: it bleeds off slowly.
  if (acc < 0 && gas > 0.5 && vf > vmax) acc *= CHASE.carry;
  acc -= (gas > 0.5 ? 0 : 0.8) + brake * CHASE.brake;
  if (c.onGrass) acc -= vf * 0.25;
  // Up a climb the car slows; down a hill it runs on.
  if (t.hill) acc -= H.gravity * H.feel * slopeAt(t.hill, c.s) * Math.sign(vf);
  vf += acc * DT;
  if (vf < 0 && !c.spin) vf = 0;
  // Steering
  let yawWant = 0;
  if (!c.spin) {
    // A tight car (your setup) won't turn as hard in the turns: it pushes up the track.
    const push =
      hands && c.balance !== null && c.balance < 0 && turnInfo(t, c.s).u >= 0
        ? 1 - CHASE.balance.tight * -c.balance
        : 1;
    const cap = Math.min(
      Math.max(vf, 0) / 7,
      ((hands ? CHASE.overHands : CHASE.overAi) * grip * push) / Math.max(vf, 6),
    );
    if (hands && t.pack && CHASE.pack.steerAngle > 0) {
      // Pack tracks: hands off holds your lane round the banking; the slider drifts you across.
      const ds = 2;
      const a = pos(t, c.s - ds, c.d);
      const b = pos(t, c.s + ds, c.d);
      const arc = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ta = tangent(t, c.s);
      const bend = wrapA(tangent(t, c.s + ds) - tangent(t, c.s - ds)) / arc;
      // Centered, it holds the lane you let go in; steering, that lane moves with you.
      if (Math.abs(hands.steer) > 0.03) c.keep = c.d;
      const want =
        hands.steer * CHASE.pack.steerAngle -
        clamp((c.keep - c.d) * CHASE.pack.steerKeep, -0.03, 0.03);
      // Measured off the way the car is going, so a little slip doesn't creep you down the banking.
      const going = c.v > 3 ? Math.atan2(c.vy, c.vx) : c.h;
      yawWant = bend * Math.max(vf, 0) + (want - wrapA(going - ta)) * CHASE.pack.steerGain;
    } else if (hands) {
      // A touch of brake helps the car turn.
      yawWant = hands.steer * cap * (1 + CHASE.brakeTurn * brake);
      // Hands off on a straight: the car settles parallel to the wall.
      if (Math.abs(hands.steer) < 0.03 && turnInfo(t, c.s).u < 0)
        yawWant = clamp(wrapA(tangent(t, c.s) - c.h) * 1.5, -0.25, 0.25);
    } else if (ai) {
      // Chase a point down the road on the line asked for.
      const look = 5 + c.v * 0.32;
      const p = pos(t, c.s + look, ai.dT);
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const ld = Math.hypot(dx, dy) || 1;
      const err = wrapA(Math.atan2(dy, dx) - c.h);
      yawWant = ((2 * Math.sin(err)) / ld) * Math.max(vf, 2);
    }
    yawWant = clamp(yawWant, -cap, cap);
  }
  c.yaw += clamp(yawWant - c.yaw, -5 * DT, 5 * DT);
  if (c.spin) c.yaw = 0;
  c.h = wrapA(c.h + (c.yaw + c.w) * DT);
  // Tires pull the car's motion back in line with its nose, as far as grip allows.
  const f2x = Math.cos(c.h);
  const f2y = Math.sin(c.h);
  const n2x = -f2y;
  const n2y = f2x;
  const wvx = fx * vf + nx * vl;
  const wvy = fy * vf + ny * vl;
  vf = wvx * f2x + wvy * f2y;
  vl = wvx * n2x + wvy * n2y;
  const sl0 = Math.abs(Math.atan2(vl, Math.max(Math.abs(vf), 1)));
  // A slide you made yourself is caught before it becomes a spin; a knock isn't.
  // Yours is caught only off the gas: stay in it past the limit and the slide grows into a spin.
  const hold = hands ? 1 - CHASE.slideGas * clamp(gas - brake, 0, 1) : 1;
  const caught = Math.abs(c.w) < 0.6 ? Math.max(0, sl0 - CHASE.slideHold) * 9 * hold : 0;
  // A loose car (your setup) has less rear bite on the gas from the middle of a turn out.
  let loose = 1;
  if (hands && c.balance !== null && c.balance > 0) {
    const u = turnInfo(t, c.s).u;
    if (u >= 0.4) loose = 1 - CHASE.balance.loose * c.balance * clamp(gas - brake, 0, 1);
  }
  const bite = (c.spin ? 0.45 : (1 + caught) * loose) * grip * DT;
  vl -= clamp(vl, -bite, bite);
  vf -=
    Math.abs(vl) *
    (c.spin ? 0.9 : CHASE.scrub + Math.max(0, sl0 - 0.1) * CHASE.slideScrub) *
    DT *
    Math.sign(vf);
  c.vx = f2x * vf + n2x * vl;
  c.vy = f2y * vf + n2y * vl;
  c.slip = Math.atan2(vl, Math.max(Math.abs(vf), 1));
  c.v = Math.hypot(c.vx, c.vy);
  c.w *= Math.exp(-(c.spin ? 0.8 : 5) * DT);
  if (!c.spin && Math.abs(c.slip) > 0.5 && c.v > 9) spinOut(race, c);
  if (c.spin && c.v < 5) {
    c.spin = false;
    c.w = 0;
    c.h = tangent(t, c.s);
    c.vx = Math.cos(c.h) * 5;
    c.vy = Math.sin(c.h) * 5;
    c.yaw = 0;
  }
  c.x += c.vx * DT;
  c.y += c.vy * DT;
  // Track position, the wall, the grass.
  const tc = toTrack(t, c.x, c.y);
  const ta = tangent(t, tc.s);
  const ox = Math.sin(ta);
  const oy = -Math.cos(ta);
  // The wall on the outside, grass inside; a road course has grass and a barrier on both sides.
  const wall = t.road ? t.o + CHASE.runoff - 1.05 : t.o - 1.05;
  const inner = -t.o - t.apron - 9;
  c.onGrass = t.road ? Math.abs(tc.d) > t.o - 0.4 : tc.d < -t.o - t.apron + 0.6;
  const side = tc.d > wall ? 1 : t.road && tc.d < -wall ? -1 : 0;
  if (side !== 0) {
    const wx = ox * side;
    const wy = oy * side;
    const over = Math.abs(tc.d) - wall;
    c.x -= wx * over;
    c.y -= wy * over;
    const vo = c.vx * wx + c.vy * wy;
    if (vo > 0) {
      c.vx -= wx * vo * 1.15;
      c.vy -= wy * vo * 1.15;
      // A hit costs speed once, by how hard it came in.
      const cut = Math.min(CHASE.wallCutMax, 0.02 + vo * CHASE.wallCut);
      c.vx *= 1 - cut;
      c.vy *= 1 - cut;
      if (vo > 0.8) {
        if (vo > CHASE.wallHard) hurt(c, (vo - CHASE.wallHard) * 4);
        race.events.push({ type: 'wall', car: c.i, x: c.x + wx, y: c.y + wy, mag: vo });
      }
    }
    // Riding the wall rubs off a little speed a second (it used to take 82% a second).
    c.vx *= 1 - CHASE.wallDrag * DT;
    c.vy *= 1 - CHASE.wallDrag * DT;
    c.wallT = 0.2;
    if (!c.spin) c.h += wrapA(ta - c.h) * 0.25;
    tc.d = wall * side;
  } else if (!t.road && tc.d < inner) {
    const over = inner - tc.d;
    c.x += ox * over;
    c.y += oy * over;
    tc.d = inner;
  }
  if (c.wallT > 0) c.wallT -= DT;
  let ds = tc.s - c.s;
  ds -= Math.round(ds / t.len) * t.len;
  c.prog += ds;
  c.s = tc.s;
  c.dRate = (tc.d - c.d) / DT;
  c.d = tc.d;
}

function hurt(c: ChaseCar, amount: number): void {
  c.damage = Math.min(100, c.damage + amount * c.damageMul);
}

function spinOut(race: ChaseRace, c: ChaseCar): void {
  c.spin = true;
  c.w = (c.w >= 0 ? 1 : -1) * Math.max(Math.abs(c.w), 3.2);
  hurt(c, CHASE.spinDamage);
  race.events.push({ type: 'spin', car: c.i });
  // Your doing, if you touched it a moment ago.
  const at = race.touched.get(c.i);
  if (!c.player && at !== undefined && race.time - at < 1.5 && !race.stats.wrecked.includes(c.i))
    race.stats.wrecked.push(c.i);
}

function collide(race: ChaseRace): void {
  const cars = race.cars;
  const t = race.t;
  const co = CHASE.carLength * 0.31;
  for (let a = 0; a < cars.length; a++)
    for (let b = a + 1; b < cars.length; b++) {
      const A = cars[a];
      const B = cars[b];
      if (!A || !B) continue;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      if (dx * dx + dy * dy > 49) continue;
      // Each car is three circles nose to tail.
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const ax = A.x + Math.cos(A.h) * co * i;
          const ay = A.y + Math.sin(A.h) * co * i;
          const bx = B.x + Math.cos(B.h) * co * j;
          const by = B.y + Math.sin(B.h) * co * j;
          let ex = bx - ax;
          let ey = by - ay;
          const dist = Math.hypot(ex, ey);
          if (dist >= 2 || dist < 1e-6) continue;
          ex /= dist;
          ey /= dist;
          const pen = (2 - dist) / 2;
          A.x -= ex * pen;
          A.y -= ey * pen;
          B.x += ex * pen;
          B.y += ey * pen;
          const vn = (B.vx - A.vx) * ex + (B.vy - A.vy) * ey;
          if (vn >= 0) continue;
          // A gentle touch in a pack doesn't bounce: the car behind stays on the bumper and pushes.
          const along = Math.abs(ex * Math.cos(A.h) + ey * Math.sin(A.h));
          const soft = t.pack && vn > -CHASE.pack.softHit && along > 0.8;
          const jn = -((soft ? 1 : 1.15) * vn) / 2;
          A.vx -= ex * jn;
          A.vy -= ey * jn;
          B.vx += ex * jn;
          B.vy += ey * jn;
          // A knock off-center turns the car; a light one barely does.
          if (jn > CHASE.knockFrom && !soft) {
            const big = jn > CHASE.bigHit;
            const k = (t.pack ? 0.06 : 0.09) * (big ? 2.2 : 1);
            const lm = big ? 3.6 : 1.4;
            const ka = (ax - A.x) * -ey * jn - (ay - A.y) * -ex * jn;
            const kb = (bx - B.x) * ey * jn - (by - B.y) * ex * jn;
            A.w += clamp(ka * k, -lm, lm);
            B.w += clamp(kb * k, -lm, lm);
          }
          const hard = t.pack ? CHASE.hardHitPack : CHASE.hardHit;
          const mine = A.player || B.player;
          const x = (ax + bx) / 2;
          const y = (ay + by) / 2;
          if (mine && jn > 0.25 && !soft) {
            const other = A.player ? B : A;
            const lastAt = race.touched.get(other.i);
            if (lastAt === undefined || race.time - lastAt > 1) {
              race.stats.contacts++;
              race.stats.hits.push(other.i);
            }
            race.touched.set(other.i, race.time);
          }
          if (jn > hard) {
            hurt(A, (jn - hard) * 2.5);
            hurt(B, (jn - hard) * 2.5);
            race.events.push({ type: 'hit', a: A.i, b: B.i, x, y, mag: jn });
          } else if (jn > 0.25) race.events.push({ type: 'rub', a: A.i, b: B.i, x, y, mag: jn });
        }
    }
}

function air(race: ChaseRace): void {
  const t = race.t;
  const reach = t.pack ? 55 : CHASE.draftReach;
  // In a pack the hole in the air is wide: a car that pulls out keeps part of the tow until it is ahead.
  const wake = t.pack ? CHASE.pack.wake : 2.2;
  for (const c of race.cars) {
    c.draftN = 0;
    c.pushN = 0;
    c.draftBy = -1;
  }
  for (const c of race.cars)
    for (const o of race.cars) {
      if (o === c) continue;
      const ds = gap(t, c, o);
      const dd = Math.abs(o.d - c.d);
      if (ds > 0 && ds < reach && dd < wake) {
        const k =
          (1 - dd / wake) * clamp(1.15 - (ds - CHASE.carLength) / (reach - CHASE.carLength), 0, 1);
        if (k > c.draftN) {
          c.draftN = k;
          c.draftBy = o.i;
        }
        if (ds < CHASE.carLength + 3 && dd < 1.4)
          o.pushN = Math.max(o.pushN, 1 - (ds - CHASE.carLength) / 3);
      }
    }
  for (const c of race.cars) {
    c.draft += clamp(c.draftN - c.draft, -CHASE.draftFade * DT, 1.6 * DT);
    c.pushed += clamp(clamp(c.pushN, 0, 1) - c.pushed, -2 * DT, 2 * DT);
  }
}

/**
 * Pressure (Nolan, Dec 26): an AI driver with a car glued to his bumper gets ragged. The longer it
 * goes on, the likelier he misses the next corner: he runs wide and slow for a moment, and now and
 * then he loses it. Every car's pressure counts the same, yours and the AI's.
 */
function pressure(race: ChaseRace): void {
  const t = race.t;
  const P = CHASE.pressure;
  if (t.pack) return;
  const calm = race.time - race.greenTime < P.calm;
  for (const c of race.cars) {
    if (c.player || c.done || c.spin) continue;
    if (c.errT > 0) {
      c.errT -= DT;
      continue;
    }
    let on = false;
    for (const o of race.cars) {
      if (o === c || o.spin) continue;
      const back = gap(t, o, c) - CHASE.carLength;
      if (back > -1 && back < P.near && Math.abs(o.d - c.d) < P.wideOf) {
        on = true;
        break;
      }
    }
    c.pressed = clamp(c.pressed + (on ? DT : -P.ease * DT), 0, P.full);
    // Turn-in: does he hit his marks?
    const was = turnInfo(t, c.s - c.v * DT).u;
    if (calm || was >= 0 || turnInfo(t, c.s).u < 0) continue;
    const worn = clamp((c.pressed - P.from) / (P.full - P.from), 0, 1);
    const turns = Math.max(2, t.turns.length);
    const chance = ((P.chance * 2) / turns) * (t.road ? P.road : 1);
    if (worn <= 0 || race.rand() >= chance * worn * c.shaky) continue;
    c.pressed = 0;
    // Big fields don't mean more yellows: the share of mistakes that are spins is for a 24-car field.
    if (race.cautions && race.rand() < P.spin * Math.min(1, 24 / race.n)) {
      c.w = 3.3;
      spinOut(race, c);
    } else {
      c.errT = P.time;
      race.events.push({ type: 'mistake', car: c.i });
    }
  }
}

function lineUp(race: ChaseRace): void {
  const t = race.t;
  const lead = Math.floor((race.order[0]?.prog ?? 0) / t.len) + 1;
  const paceV = t.vmax * CHASE.paceSpeed;
  race.order.forEach((c, k) => {
    const g = gridSpot(t, k);
    const p = pos(t, g.s, g.d);
    Object.assign(c, {
      x: p.x,
      y: p.y,
      h: tangent(t, g.s),
      vx: paceV * Math.cos(tangent(t, g.s)),
      vy: paceV * Math.sin(tangent(t, g.s)),
      v: paceV,
      w: 0,
      yaw: 0,
      spin: false,
      slip: 0,
      s: norm(t, g.s),
      d: g.d,
      gridD: g.d,
      dT: g.d,
      prog: lead * t.len + (g.s - t.sf),
      passD: null,
      passT: 0,
      draft: 0,
      pushed: 0,
      onGrass: false,
      pressed: 0,
      errT: 0,
      lineAt: -1,
    });
    c.lap = Math.max(0, Math.floor(c.prog / t.len));
  });
  race.green = false;
  race.greenAt = race.time + CHASE.countdown;
  race.restartFrom = race.player.place;
  race.events.push({ type: 'restart' });
}

/** Rounds you can change your setup by under one caution. */
export const CHASE_ADJUST = 2;

/** Whether you can change your setup now: under a caution, until the green. */
export function canAdjust(race: ChaseRace): boolean {
  return (
    race.player.balance !== null &&
    !race.over &&
    (race.caution > 0 || (!race.green && race.stats.cautions > 0))
  );
}

/**
 * Change your setup under a caution by one round: +1 looser, -1 tighter, up
 * to `CHASE_ADJUST` rounds either way under each caution.
 */
export function adjustSetup(race: ChaseRace, by: 1 | -1): boolean {
  const p = race.player;
  if (!canAdjust(race) || p.balance === null) return false;
  if (Math.abs(race.cautionAdjust + by) > CHASE_ADJUST) return false;
  p.balance += by;
  race.adjusted += by;
  race.cautionAdjust += by;
  return true;
}

/** One 1/60 s tick. `input` drives your car; without it the AI does (the bot, and after the flag). */
export function stepChase(race: ChaseRace, input: ChaseInput | null): void {
  const t = race.t;
  const p = race.player;
  const st = race.stats;
  race.tick++;
  race.time = race.tick * DT;
  if (!race.green && race.time >= race.greenAt) {
    race.green = true;
    race.greenTime = race.time;
    race.events.push({ type: 'green', restart: st.cautions > 0 });
    // The crew radios how the car feels two laps in, and a lap after each restart.
    if (p.balance !== null) race.feelLap = p.lap + (st.cautions > 0 ? 1 : 2);
  }
  air(race);
  for (const c of race.cars) {
    const before = c.lap;
    // Until the green your car rolls in line on its own: no steering or pedals on the pace laps.
    if (c.player && input && !c.done && race.green) stepCar(race, c, null, input);
    else stepCar(race, c, drive(race, c), null);
    c.lap = Math.max(0, Math.floor(c.prog / t.len));
    traceCar(race, c);
    // Lap times, under green only.
    if (c.lap > before && race.green) {
      const lt = c.lineAt >= 0 ? race.time - c.lineAt : 0;
      traceLap(race, c, lt > 0 && (c.best === 0 || lt < c.best));
      // No driver laps the same twice: their skill moves a little each lap, more for some.
      if (!c.player)
        c.skill = Math.min(CHASE.skillCap, c.skill0 + (race.rand() * 2 - 1) * c.wobble);
      if (c.lineAt >= 0) {
        if (c.best === 0 || lt < c.best) c.best = lt;
        c.lapSum += lt;
        c.lapN++;
        if (c.player) {
          st.laps.push(lt);
          st.lastLap = lt;
          if (st.bestLap === 0 || lt < st.bestLap) st.bestLap = lt;
        } else if (st.fieldBest === 0 || lt < st.fieldBest) st.fieldBest = lt;
      }
      c.lineAt = race.time;
      if (c.player) {
        const leader = race.order[0];
        if (leader) st.leaders.push(leader.i);
        if (leader === c) st.lapsLed++;
        if (c.lap >= race.feelLap && c.balance !== null && race.caution === 0) {
          race.feelLap = Infinity;
          race.events.push({ type: 'feel', feel: c.balance });
        }
      }
    }
  }
  collide(race);
  // Too much damage (Legend): your race is over where it stands.
  if (!race.out && !p.done && p.damage >= race.outAt) {
    race.out = true;
    race.over = true;
    race.events.push({ type: 'out' });
  }
  const live = race.green && race.caution === 0;
  if (live && p.draft > 0.3) st.draftSeconds += DT;
  if (live) pressure(race);
  // Now and then a car gets loose on its own in a turn.
  if (
    live &&
    race.cautions &&
    race.time - race.greenTime > 8 &&
    race.rand() < DT / CHASE.looseEvery
  ) {
    const c = race.cars[Math.floor(race.rand() * race.n)];
    if (c && !c.player && !c.done && !c.spin) {
      const u = turnInfo(t, c.s).u;
      if (u > 0.2 && u < 0.8) {
        c.w = 3.3;
        spinOut(race, c);
      }
    }
  }
  // A spin brings out the yellow: a moment to see it, then the field lines up for a rolling restart.
  if (
    live &&
    race.cautions &&
    race.finished === 0 &&
    race.time - race.greenTime > 5 &&
    Math.floor((race.order[0]?.prog ?? 0) / t.len) < race.laps - 1 &&
    race.events.some((e) => e.type === 'spin')
  ) {
    race.caution = CHASE.cautionShow;
    st.cautions++;
    race.events.push({ type: 'caution' });
    // Under the yellow every crew can make a change: you pick yours, the AI's come a round closer.
    race.cautionAdjust = 0;
    race.feelLap = Infinity;
    for (const c of race.cars)
      if (!c.player && c.balance !== null && c.balance !== 0) c.balance -= Math.sign(c.balance);
  }
  if (race.caution > 0) {
    race.caution -= DT;
    if (race.caution <= 0) {
      race.caution = 0;
      lineUp(race);
    }
  }
  const order = race.cars
    .slice()
    .sort((a, b) =>
      a.done && b.done ? a.place - b.place : a.done ? -1 : b.done ? 1 : b.prog - a.prog,
    );
  order.forEach((c, k) => {
    if (!c.done) c.place = k + 1;
  });
  race.order = order;
  // Spots gained under green, and in the seconds after a restart.
  if (live && race.time - race.greenTime > 1 && p.place < race.lastPlace)
    st.passes += race.lastPlace - p.place;
  race.lastPlace = p.place;
  if (race.restartFrom > 0 && race.green && race.time - race.greenTime > CHASE.restartWindow) {
    st.restartGains += Math.max(0, race.restartFrom - p.place);
    race.restartFrom = -1;
  }
  for (const c of order) {
    if (!c.done && c.prog >= race.laps * t.len) {
      c.done = true;
      race.finished++;
      c.place = race.finished;
      c.finishTime = race.time;
      if (c.player) race.over = true;
    }
  }
}

/** Skill and pace for an AI driver from their stars, the team's car and the difficulty. */
export function aiEntry(num: string, stars: number, car: number, level: Difficulty): ChaseEntry {
  const a = CHASE.ai[level];
  return {
    num,
    skill: a.skill + (stars - 3) * CHASE.skillPerStar,
    pace: a.pace + car + (stars - 3) * CHASE.pacePerStar,
    stars,
  };
}
