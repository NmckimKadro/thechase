/**
 * The tracks as data: what kind of track it is, its outline and banking, how
 * long it is in miles and what it looks like. The race (`src/chase/sim.ts`,
 * `chaseTrack`) scales the outline to its lap and drives it. A track with a
 * `shape` (shape.ts: tri-ovals, eggs, paperclips, triangles, road courses) has
 * its own turns; without one it is a stadium oval of its `straight` and
 * `radius`.
 */
import type { Corner, Path } from './shape';

/** Track types. Drafting is strongest on superspeedways and weakest on short tracks. */
export type TrackKind = 'short' | 'intermediate' | 'superspeedway';

/** Time of day for the venue: the sky, the lights. */
export type Scenery = 'dusk' | 'night' | 'day';

/** The racing surface (the look only). */
export type Surface = 'asphalt' | 'concrete' | 'dirt';

/** A turn along an outline: where it starts and ends, and its tightest radius. */
export interface Turn {
  s0: number;
  s1: number;
  r: number;
}

/**
 * Banking by stretch, in degrees: each turn's (in order from the line), the
 * straights' and a tri-oval's dogleg. Missing ones take the track's banking.
 */
export interface Banks {
  turns?: readonly number[];
  straight?: number;
  dogleg?: number;
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  /** A stadium oval's straight and turn radius (the outline when there's no `shape`). */
  straight: number;
  radius: number;
  /** Banking in the turns, degrees. */
  banking: number;
  /** Shown speed and lap length. */
  mph: number;
  miles: number;
  scenery: Scenery;
  /** The outline (shape.ts), counterclockwise. */
  shape?: readonly Corner[];
  /** An outline for the race only, when it differs from the one drawn on menus. */
  chaseShape?: readonly Corner[];
  banks?: Banks;
  /** Where the start/finish line sits, as a share of the way to turn 1 (half when missing). */
  startAt?: number;
  /** Track width × the kind's. */
  width?: number;
  surface?: Surface;
  /** A road course: every arc is a turn, both ways, flat, grass both sides. */
  road?: boolean;
  /** The quick way round is up by the wall in every turn (`CHASE.wall`). */
  wallGroove?: boolean;
  /** The series' car: every speed × it (lower series are slower; car-class.ts). */
  power?: number;
}

export interface TrackSpec {
  id: string;
  name: string;
  kind: TrackKind;
  straight: number;
  radius: number;
  banking?: number;
  mph?: number;
  miles?: number;
  scenery?: Scenery;
  shape?: readonly Corner[];
  chaseShape?: readonly Corner[];
  banks?: Banks;
  startAt?: number;
  width?: number;
  surface?: Surface;
  road?: boolean;
  wallGroove?: boolean;
}

/**
 * How turns are found on an outline: arcs up to `wide` × the tightest radius
 * are turns (doglegs and long sweeps aren't), and arcs closer than `join` × the
 * radius run together as one turn.
 */
export const TURNS = {
  wide: 3,
  join: 0.3,
};

/** The turns of an outline, in order from s = 0. */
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
    } else out.push({ s0: a.s0, s1: a.s0 + a.len, r: a.r });
  }
  return out;
}

/** A track from its spec, with the defaults filled in. */
export function createTrack(spec: TrackSpec): Track {
  return {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    straight: spec.straight,
    radius: spec.radius,
    banking: spec.banking ?? 20,
    mph: spec.mph ?? 172,
    miles: spec.miles ?? 1.5,
    scenery: spec.scenery ?? 'dusk',
    ...(spec.shape ? { shape: spec.shape } : {}),
    ...(spec.surface ? { surface: spec.surface } : {}),
    ...(spec.chaseShape ? { chaseShape: spec.chaseShape } : {}),
    ...(spec.banks ? { banks: spec.banks } : {}),
    ...(spec.startAt !== undefined ? { startAt: spec.startAt } : {}),
    ...(spec.width !== undefined ? { width: spec.width } : {}),
    ...(spec.road ? { road: true } : {}),
    ...(spec.wallGroove ? { wallGroove: true } : {}),
  };
}
