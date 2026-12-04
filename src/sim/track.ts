/**
 * Track geometry. A stadium oval: two straights joined by two half circles.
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

export interface Track {
  kind: TrackKind;
  /** Draft strength, from DRAFT_BY_KIND unless the spec sets it. */
  draft: number;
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
}

export interface OvalSpec {
  kind?: TrackKind;
  draft?: number;
  straight: number;
  radius: number;
  laneWidth: number;
  lanes: number;
}

export function createOval(spec: OvalSpec): Track {
  const length = 2 * spec.straight + 2 * Math.PI * spec.radius;
  const kind = spec.kind ?? 'intermediate';
  return {
    ...spec,
    kind,
    draft: spec.draft ?? DRAFT_BY_KIND[kind],
    length,
    startLine: spec.straight / 2,
  };
}

/** The prototype's stadium oval, raced as an intermediate. */
export const PROTOTYPE_OVAL: Track = createOval({
  kind: 'intermediate',
  straight: 200,
  radius: 95,
  laneWidth: 9,
  lanes: 3,
});

/** True when distance `s` is in one of the two corners. */
export function inCorner(track: Track, s: number): boolean {
  const { straight: ls, radius: r, length: tl } = track;
  const d = ((s % tl) + tl) % tl;
  return (d >= ls && d < ls + Math.PI * r) || d >= 2 * ls + Math.PI * r;
}

/** Distance from `s` to the start of the next corner (0 inside a corner). */
export function distanceToCorner(track: Track, s: number): number {
  if (inCorner(track, s)) return 0;
  const { straight: ls, radius: r, length: tl } = track;
  const d = ((s % tl) + tl) % tl;
  return d < ls ? ls - d : 2 * ls + Math.PI * r - d;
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
