/**
 * Track geometry. By default a stadium oval: two straights joined by two half
 * circles. A track with a `shape` (shape.ts: tri-ovals, eggs, paperclips,
 * triangles...) has its own turns instead, each with its own speed.
 * A car's position along the track is `s`, its distance along the centerline.
 * `s` keeps increasing (no wrap); `pos` wraps it for drawing.
 */
/** Track types. Drafting is strongest on superspeedways and weakest on short tracks. */
export type TrackKind = 'short' | 'intermediate' | 'superspeedway';

/**
 * How strong the draft is on each kind of track, as a share of the full
 * draft bonus. Pack racing only happens on superspeedways; elsewhere the field
 * strings out.
 */
export const DRAFT_BY_KIND: Record<TrackKind, number> = {
  short: 0.25,
  intermediate: 0.5,
  superspeedway: 1.25,
};

/**
 * Bump drafting: how much a line of cars pushes the car at its front, as a
 * share of PUSH.line. Only superspeedways: elsewhere cars just ride bumpers.
 */
export const PUSH_BY_KIND: Record<TrackKind, number> = {
  short: 0,
  intermediate: 0,
  superspeedway: 1,
};

/** Scenery sets the sky and lighting; the renderer owns the colors. */
export type Scenery = 'dusk' | 'night' | 'day';

import { pieces, scaleTo, type Corner, type Path } from './shape';
export type Surface = 'asphalt' | 'concrete' | 'dirt';

/** One turn of a shaped track: where it starts and ends along the lap, its tightest radius and its speed. */
export interface Turn {
  s0: number;
  s1: number;
  r: number;
  /** Corner limit scale against the track's tightest turn (1): wider turns carry more speed. */
  speed: number;
}

export interface Track {
  /** Stable id for saves and the menu, e.g. "cedar-hollow". */
  id: string;
  /** Fictional name shown to the player. */
  name: string;
  kind: TrackKind;
  /** Draft strength, from DRAFT_BY_KIND unless the spec sets it. */
  draft: number;
  /** Bump-draft strength, from PUSH_BY_KIND unless the spec sets it. */
  push: number;
  /** Straightaway length. */
  straight: number;
  /** Corner radius at the centerline. */
  radius: number;
  /** Lateral distance between lane centers. */
  laneWidth: number;
  /** Number of racing lanes (3 or 4). Lane 0 is the bottom (inside) lane. */
  lanes: number;
  /** Lap length along the centerline. */
  length: number;
  /** Distance of the start/finish line from s = 0. */
  startLine: number;
  /** Corner banking in degrees (drawn as camera roll; also why some tracks carry more corner speed). */
  banking: number;
  /** Corner speed limit as a share of the standard limit: under 1 means more braking (short tracks). */
  corner: number;
  /**
   * Top speed without the draft, as a share of base speed, for every car
   * (superspeedways: everyone is flat out at the same speed, so the draft decides).
   * 9 means no cap.
   */
  topSpeed: number;
  /** Share of the corner limit the AI carries (under 1 on short tracks, where the brake point is your edge). */
  aiCorner: number;
  /** Speed shown in mph at base speed, so a short track reads slower than a superspeedway. */
  mph: number;
  /** Real-world lap length shown in the menu, in miles. */
  miles: number;
  /** Typical green-flag lap time in seconds (measured with the balance bot); sets lap counts for a race length. */
  lapSeconds: number;
  scenery: Scenery;
  /** How much more corner speed the top lane carries than usual (progressive banking): × LINE.spread. */
  laneSpread: number;
  /** The track's outline: corners of a rounded polygon (shape.ts), scaled to the lap. Stadium oval when absent. */
  shape?: readonly Corner[];
  /** The turns, worked out from `shape` (absent on stadium ovals). */
  turns?: readonly Turn[];
  /**
   * The 3D race only (the lane race ignores these). `chaseShape` is its outline
   * when it differs from `shape` (Sunflower keeps the prototype's stadium oval
   * for the lane race's balance targets); `banks` the real banking by turn
   * (in the order of the turns), on the straights and through a tri-oval's
   * dogleg; `startAt` how far down the frontstretch the line is (0.5, halfway,
   * when absent); `width` the track's width against its kind's (1 when absent).
   */
  chaseShape?: readonly Corner[];
  banks?: Banks;
  startAt?: number;
  width?: number;
  /** Racing surface, for the look: asphalt unless set. */
  surface?: Surface;
  /** A road course: right and left turns, flat corners (the chase-view race only). */
  road?: boolean;
  /**
   * The car class's power (data/car-class.ts): every speed in the race is
   * × this, so lower series run slower laps. 1 (the Premier car) when absent.
   */
  power?: number;
  /**
   * How forgiving the car is into a corner: × CORNER_FEEL margin (how far over the
   * limit before it goes loose) and × LINE.slideSeconds. 1 when absent.
   */
  handling?: number;
  /**
   * The groove (Nolan, Dec 8): the fast lane(s) through each turn, in the
   * order of `turns` (a stadium oval has one entry for both ends). null is a
   * turn where every lane is equal. Absent: no groove, the old lane physics.
   */
  grooves?: readonly (readonly number[] | null)[];
  /**
   * The straightaway groove (Nolan, Dec 9): the lane(s) that carry a little
   * more speed down the straights, like the wall at Indianapolis. Absent: every
   * lane is equal on the straights. Never on superspeedways.
   */
  straightGroove?: readonly number[];
}

/**
 * Where the groove is through a turn: a lane name, two lanes joined with +,
 * or equal. `middle` is lane 1 and `second` lane 1 too (on four lanes the
 * second from the bottom); `top` is the top lane.
 */
export type GrooveSpec =
  'bottom' | 'middle' | 'second' | 'top' | 'bottom+top' | 'bottom+second' | 'equal';

export function grooveLanes(spec: GrooveSpec, lanes: number): number[] | null {
  const lane = (n: string) => (n === 'bottom' ? 0 : n === 'top' ? lanes - 1 : 1);
  return spec === 'equal' ? null : spec.split('+').map(lane);
}

/** Real banking, degrees: each turn (in the order of the turns), the straights, and a dogleg that isn't a turn. */
export interface Banks {
  turns?: readonly number[];
  straight?: number;
  dogleg?: number;
}

export interface OvalSpec {
  id?: string;
  name?: string;
  kind?: TrackKind;
  draft?: number;
  push?: number;
  banking?: number;
  corner?: number;
  topSpeed?: number;
  aiCorner?: number;
  mph?: number;
  miles?: number;
  lapSeconds?: number;
  scenery?: Scenery;
  laneSpread?: number;
  shape?: readonly Corner[];
  chaseShape?: readonly Corner[];
  banks?: Banks;
  startAt?: number;
  width?: number;
  surface?: Surface;
  road?: boolean;
  /** The groove: one for every turn, or one per turn in the order of the shape's turns. */
  groove?: GrooveSpec | readonly GrooveSpec[];
  /** The straightaway groove, e.g. 'top' for the wall. */
  straightGroove?: GrooveSpec;
  straight: number;
  radius: number;
  laneWidth: number;
  lanes: number;
}

/**
 * How the turns of a shape are found and rated. An arc counts as a turn when
 * it is tighter than `wide` × the tightest one (doglegs and the long sweep of
 * a D-oval's frontstretch don't); arcs with only a short chute between them
 * (under `join` × the radius) are one turn. A turn's speed grows with the log of its radius over the
 * tightest one, up to `maxSpeed`.
 */
export const TURNS = {
  wide: 3,
  /** Arcs with less straight than this × the radius between them are one turn. */
  join: 0.3,
  perLog: 0.1,
  maxSpeed: 1.06,
  /**
   * The bottom lane's shortcut through a turn is figured on at least this
   * radius: on a paperclip's real radius the bottom lane would be 12% shorter
   * than the top and nobody could pass on the outside.
   */
  shortcutRadius: 55,
};

export function turnsOf(path: Path): Turn[] {
  const arcs = path.pieces.filter((p) => p.kind === 'arc');
  const minR = Math.min(...arcs.map((a) => (a.kind === 'arc' ? a.r : Infinity)));
  const out: Turn[] = [];
  for (const a of arcs) {
    if (a.kind !== 'arc' || a.r > TURNS.wide * minR) continue;
    const last = out[out.length - 1];
    if (last && a.s0 - last.s1 < TURNS.join * Math.min(last.r, a.r)) {
      last.s1 = a.s0 + a.len;
      last.r = Math.min(last.r, a.r);
    } else out.push({ s0: a.s0, s1: a.s0 + a.len, r: a.r, speed: 1 });
  }
  for (const t of out) t.speed = Math.min(TURNS.maxSpeed, 1 + TURNS.perLog * Math.log(t.r / minR));
  return out;
}

export function createOval(spec: OvalSpec): Track {
  const kind = spec.kind ?? 'intermediate';
  const stadium = 2 * spec.straight + 2 * Math.PI * spec.radius;
  // A shaped track keeps the lap length its straight and radius give, so its
  // lap times stay in line with a stadium oval of the same size.
  const length = stadium;
  let turns: Turn[] | undefined;
  let startLine = spec.straight / 2;
  if (spec.shape) {
    turns = turnsOf(pieces(scaleTo(spec.shape, length)));
    // The line sits halfway down the frontstretch (at a tri-oval's dogleg).
    startLine = (turns[0]?.s0 ?? 0) / 2;
  }
  return {
    id: spec.id ?? 'oval',
    name: spec.name ?? 'Test Oval',
    kind,
    draft: spec.draft ?? DRAFT_BY_KIND[kind],
    push: spec.push ?? PUSH_BY_KIND[kind],
    straight: spec.straight,
    radius: spec.radius,
    laneWidth: spec.laneWidth,
    lanes: spec.lanes,
    length,
    startLine,
    banking: spec.banking ?? 20,
    corner: spec.corner ?? 1,
    topSpeed: spec.topSpeed ?? 9,
    aiCorner: spec.aiCorner ?? 1,
    mph: spec.mph ?? 172,
    miles: spec.miles ?? 1.5,
    lapSeconds: spec.lapSeconds ?? length / 87,
    scenery: spec.scenery ?? 'dusk',
    laneSpread: spec.laneSpread ?? 1,
    ...(spec.shape && turns ? { shape: spec.shape, turns } : {}),
    ...(spec.surface ? { surface: spec.surface } : {}),
    ...(spec.chaseShape ? { chaseShape: spec.chaseShape } : {}),
    ...(spec.banks ? { banks: spec.banks } : {}),
    ...(spec.startAt !== undefined ? { startAt: spec.startAt } : {}),
    ...(spec.width !== undefined ? { width: spec.width } : {}),
    ...(spec.road ? { road: true } : {}),
    ...(spec.groove ? { grooves: grooveList(spec.groove, spec.lanes, turns?.length ?? 1) } : {}),
    ...(spec.straightGroove && spec.straightGroove !== 'equal'
      ? { straightGroove: grooveLanes(spec.straightGroove, spec.lanes) ?? [] }
      : {}),
  };
}

function grooveList(
  g: GrooveSpec | readonly GrooveSpec[],
  lanes: number,
  turns: number,
): (number[] | null)[] {
  const list: readonly GrooveSpec[] = typeof g === 'string' ? Array(turns).fill(g) : g;
  if (list.length !== turns) throw new Error(`groove needs ${turns} turns, got ${list.length}`);
  return list.map((x) => grooveLanes(x, lanes));
}

/** The prototype's stadium oval, raced as an intermediate. */
export const PROTOTYPE_OVAL: Track = createOval({
  id: 'prototype',
  name: 'Prototype Oval',
  kind: 'intermediate',
  straight: 200,
  radius: 95,
  laneWidth: 9,
  lanes: 3,
});

/** True when distance `s` is in one of the two corners. */
export function inCorner(track: Track, s: number): boolean {
  if (track.turns) return turnAt(track, s) !== null;
  const { straight: ls, radius: r, length: tl } = track;
  const d = ((s % tl) + tl) % tl;
  return (d >= ls && d < ls + Math.PI * r) || d >= 2 * ls + Math.PI * r;
}

/** Distance from `s` to the start of the next corner (0 inside a corner). */
export function distanceToCorner(track: Track, s: number): number {
  if (inCorner(track, s)) return 0;
  if (track.turns) {
    const d = ((s % track.length) + track.length) % track.length;
    const next = track.turns.find((t) => t.s0 > d) ?? track.turns[0];
    return next ? (next.s0 - d + track.length) % track.length : Infinity;
  }
  const { straight: ls, radius: r, length: tl } = track;
  const d = ((s % tl) + tl) % tl;
  return d < ls ? ls - d : 2 * ls + Math.PI * r - d;
}

/**
 * How far through the turn at `s` the car is, 0 at its start to 1 at its end;
 * -1 on a straight.
 */
export function turnProgress(track: Track, s: number): number {
  const d = ((s % track.length) + track.length) % track.length;
  if (track.turns) {
    const t = turnAt(track, s);
    return t ? (d - t.s0) / (t.s1 - t.s0) : -1;
  }
  const { straight: ls, radius: r } = track;
  const arc = Math.PI * r;
  if (d >= ls && d < ls + arc) return (d - ls) / arc;
  if (d >= 2 * ls + arc) return (d - 2 * ls - arc) / arc;
  return -1;
}

/** The turn at distance `s` on a shaped track, or null (on a straight, or on a stadium oval). */
export function turnAt(track: Track, s: number): Turn | null {
  if (!track.turns) return null;
  const d = ((s % track.length) + track.length) % track.length;
  for (const t of track.turns) if (d >= t.s0 && d < t.s1) return t;
  return null;
}

/** The turn at `s`, or the next one ahead on a straight (its index in `turns`; 0 on a stadium oval). */
export function turnIndexAhead(track: Track, s: number): number {
  if (!track.turns || track.turns.length === 0) return 0;
  const d = ((s % track.length) + track.length) % track.length;
  const i = track.turns.findIndex((t) => d < t.s1);
  return i < 0 ? 0 : i;
}

/** The groove lanes through the turn at `s` (or the next one), null when every lane is equal. */
export function grooveAt(track: Track, s: number): readonly number[] | null {
  return track.grooves?.[turnIndexAhead(track, s)] ?? null;
}

/** Corner speed scale at `s`: 1 on a stadium oval or in a shaped track's tightest turn. */
export function turnSpeed(track: Track, s: number): number {
  return turnAt(track, s)?.speed ?? 1;
}

/** The radius of the turn at `s` (the stadium's corner radius when it has no shape). */
export function turnRadius(track: Track, s: number): number {
  const t = turnAt(track, s);
  return t ? Math.max(t.r, TURNS.shortcutRadius) : track.radius;
}

/** Lateral offset of a (fractional) lane from the centerline. */
export function laneOffset(track: Track, lane: number): number {
  return (lane - (track.lanes - 1) / 2) * track.laneWidth;
}

/** Top-down x/y of a point `offset` units outside the centerline at distance `s`. */
export function pos(track: Track, s: number, offset: number): [number, number] {
  const { straight: ls, radius: r, length: tl } = track;
  const PI = Math.PI;
  s = ((s % tl) + tl) % tl;
  if (s < ls) return [-ls / 2 + s, r + offset];
  if (s < ls + PI * r) {
    const a = PI / 2 - (s - ls) / r;
    return [ls / 2 + (r + offset) * Math.cos(a), (r + offset) * Math.sin(a)];
  }
  if (s < 2 * ls + PI * r) return [ls / 2 - (s - ls - PI * r), -(r + offset)];
  const a = -PI / 2 - (s - 2 * ls - PI * r) / r;
  return [-ls / 2 + (r + offset) * Math.cos(a), (r + offset) * Math.sin(a)];
}
