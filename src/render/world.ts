/**
 * The track as the renderer sees it: the centerline sampled every half unit,
 * with the turns eased in and out (the curvature is smoothed, like the spiral
 * easements real tracks are built with) so the camera never snaps into a
 * corner. The lap still closes: smoothing keeps the total turn, and the small
 * gap it leaves in position is spread around the lap.
 *
 * Pure geometry, render side only. Distances along the lap (`s`) are the
 * sim's: the renderer just puts them somewhere in the world.
 */
import type { Track } from '../sim';
import { curvatureAt, pathPos, pieces, scaleTo, type Corner } from '../sim/shape';

export interface World {
  length: number;
  /** Samples per lap and the distance between them. */
  n: number;
  ds: number;
  x: Float64Array;
  y: Float64Array;
  /** Heading in radians, unwrapped: it grows by 2π over a lap. */
  h: Float64Array;
  /** Smoothed curvature (1 / radius) at each sample. */
  k: Float64Array;
}

/** The track's outline: its own shape, or a stadium oval from straight and radius. */
export function cornersOf(track: Track): readonly Corner[] {
  if (track.shape) return track.shape;
  const L = track.straight;
  const r = track.radius;
  const W = L + 2 * r;
  return [
    { x: -W / 2, y: -r, r },
    { x: W / 2, y: -r, r },
    { x: W / 2, y: r, r },
    { x: -W / 2, y: r, r },
  ];
}

const cache = new Map<string, World>();

/** A sample, 0 past the end (never happens: the indexes are in range). */
const v = (a: Float64Array, i: number): number => a[i] ?? 0;

export function worldFor(track: Track): World {
  const key = `${track.id}|${track.length}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const path = pieces(scaleTo(cornersOf(track), track.length));
  const L = path.length;
  const n = Math.max(200, Math.ceil(L / 0.5));
  const ds = L / n;
  const raw = new Float64Array(n);
  let minR = Infinity;
  for (let i = 0; i < n; i++) {
    const c = curvatureAt(path, (i + 0.5) * ds);
    raw[i] = c;
    if (c > 0) minR = Math.min(minR, 1 / c);
  }
  // Ease the turns: a centered moving average, about half the tightest radius long.
  const win = Math.max(1, Math.round(Math.min(60, Math.max(12, minR * 0.6)) / ds));
  const k = new Float64Array(n);
  let sum = 0;
  for (let j = -win; j <= win; j++) sum += v(raw, ((j % n) + n) % n);
  for (let i = 0; i < n; i++) {
    k[i] = sum / (2 * win + 1);
    sum += v(raw, (i + win + 1) % n) - v(raw, (((i - win) % n) + n) % n);
  }
  const x = new Float64Array(n + 1);
  const y = new Float64Array(n + 1);
  const h = new Float64Array(n + 1);
  const [x0, y0] = pathPos(path, 0);
  const [x1, y1] = pathPos(path, 0.01);
  x[0] = x0;
  y[0] = y0;
  h[0] = Math.atan2(y1 - y0, x1 - x0);
  for (let i = 0; i < n; i++) {
    const mid = v(h, i) + (v(k, i) * ds) / 2;
    x[i + 1] = v(x, i) + Math.cos(mid) * ds;
    y[i + 1] = v(y, i) + Math.sin(mid) * ds;
    h[i + 1] = v(h, i) + v(k, i) * ds;
  }
  const ex = v(x, n) - v(x, 0);
  const ey = v(y, n) - v(y, 0);
  for (let i = 0; i <= n; i++) {
    x[i] = v(x, i) - (ex * i) / n;
    y[i] = v(y, i) - (ey * i) / n;
  }
  const w: World = { length: L, n, ds, x, y, h, k };
  cache.set(key, w);
  return w;
}

export interface WorldPoint {
  x: number;
  y: number;
  /** Heading, unwrapped across laps. */
  h: number;
  /** Curvature here. */
  k: number;
}

/** Where distance `s` is (any lap), interpolated between samples. */
export function at(w: World, s: number): WorldPoint {
  const lap = Math.floor(s / w.length);
  const d = s - lap * w.length;
  const f = d / w.ds;
  const i = Math.min(w.n - 1, Math.floor(f));
  const t = f - i;
  return {
    x: v(w.x, i) + (v(w.x, i + 1) - v(w.x, i)) * t,
    y: v(w.y, i) + (v(w.y, i + 1) - v(w.y, i)) * t,
    h: v(w.h, i) + (v(w.h, i + 1) - v(w.h, i)) * t + lap * 2 * Math.PI,
    k: v(w.k, i),
  };
}
