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

import type { Corner } from './shape';
export type Surface = 'asphalt' | 'concrete' | 'dirt';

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
  /** Tire wear multiplier: rough, slow-corner tracks wear more. */
  tireWear: number;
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
  /** Drawn shape (mockup): corners of a filleted polygon, scaled to the lap. */
  shape?: readonly Corner[];
  surface?: Surface;
}

export interface OvalSpec {
  id?: string;
  name?: string;
  kind?: TrackKind;
  draft?: number;
  push?: number;
  banking?: number;
  corner?: number;
  tireWear?: number;
  topSpeed?: number;
  aiCorner?: number;
  mph?: number;
  miles?: number;
  lapSeconds?: number;
  scenery?: Scenery;
  shape?: readonly Corner[];
  surface?: Surface;
  straight: number;
  radius: number;
  laneWidth: number;
  lanes: number;
}

export function createOval(spec: OvalSpec): Track {
  const length = 2 * spec.straight + 2 * Math.PI * spec.radius;
  const kind = spec.kind ?? 'intermediate';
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
    startLine: spec.straight / 2,
    banking: spec.banking ?? 20,
    corner: spec.corner ?? 1,
    tireWear: spec.tireWear ?? 1,
    topSpeed: spec.topSpeed ?? 9,
    aiCorner: spec.aiCorner ?? 1,
    mph: spec.mph ?? 172,
    miles: spec.miles ?? 1.5,
    lapSeconds: spec.lapSeconds ?? length / 87,
    scenery: spec.scenery ?? 'dusk',
    ...(spec.shape ? { shape: spec.shape } : {}),
    ...(spec.surface ? { surface: spec.surface } : {}),
  };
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
