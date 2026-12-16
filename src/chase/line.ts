/**
 * A road course's racing line, worked out from the outline: the path through
 * the track's width that bends the least. It uses all the road (wide in, down
 * to the apex, wide out), straightens a string of esses into one flowing path
 * and gives up one corner to set up the next, the way drivers do. Pure math,
 * no randomness; the result is cached per track.
 */
import { pathPos, type Path } from '../sim/shape';
import { curvAt, slopeAt, type Hill } from './hills';

export interface RaceLine {
  /** Samples round the lap and the spacing between them along the centerline. */
  n: number;
  ds: number;
  /** How far outside the centerline the line runs at each sample. */
  d: Float64Array;
  /** The line's curvature there (1/m, positive turning left). */
  k: Float64Array;
  /** The fastest the tires carry the line there (not capped at top speed). */
  vc: Float64Array;
  /** A lone car's speed: `vc`, top speed, braking for what's ahead, pulling away from what's behind. */
  v: Float64Array;
  /** The next slow corner from each sample: how far to its apex, its apex speed, and which side is its inside (1 or -1, as `d`). */
  apexDist: Float64Array;
  apexV: Float64Array;
  apexSide: Int8Array;
  /** A lone car's lap, seconds. */
  lap: number;
}

export interface LineSpec {
  path: Path;
  /** The lap, and how far either side of the centerline the line may use. */
  len: number;
  half: number;
  /** How far inside the centerline it may go, when that isn't `half` (an oval's apron). */
  inside?: number;
  /** Grip (m/s²), the share of it the line plans to use, top speed, the engine's pull and planned braking. */
  grip: number;
  /** Grip along the lap against `grip`, at a point and a way across (a turn banked steeper or flatter, a wall groove), 1 when absent. */
  gripAt?: (s: number, d: number) => number;
  use: number;
  vmax: number;
  a0: number;
  brake: number;
  /** The road's hills, if any, and gravity: a climb slows the pull and helps the brakes, a crest lightens the tires. */
  hill?: Hill | null;
  gravity?: number;
  /** The share of the drawn hill the car feels (CHASE.hills.feel). */
  feel?: number;
  loadMin?: number;
  loadMax?: number;
}

/** The spacing the finished line is sampled at, about. */
const STEP = 3;
/** Coarse to fine: each level halves the spacing. */
const LEVELS = 4;

function relax(
  cx: Float64Array,
  cy: Float64Array,
  nx: Float64Array,
  ny: Float64Array,
  d: Float64Array,
  lo: number,
  half: number,
  sweeps: number,
): void {
  const n = d.length;
  const px = (i: number) => (cx[i] ?? 0) + (nx[i] ?? 0) * (d[i] ?? 0);
  const py = (i: number) => (cy[i] ?? 0) + (ny[i] ?? 0) * (d[i] ?? 0);
  for (let it = 0; it < sweeps; it++)
    for (let i = 0; i < n; i++) {
      const a = (i + n - 2) % n;
      const b = (i + n - 1) % n;
      const e = (i + 1) % n;
      const f = (i + 2) % n;
      const ux = nx[i] ?? 0;
      const uy = ny[i] ?? 0;
      const ix = cx[i] ?? 0;
      const iy = cy[i] ?? 0;
      // The three bends this point is part of, with the point at the centerline.
      const A = (px(a) - 2 * px(b) + ix) * ux + (py(a) - 2 * py(b) + iy) * uy;
      const B = (px(b) - 2 * ix + px(e)) * ux + (py(b) - 2 * iy + py(e)) * uy;
      const C = (ix - 2 * px(e) + px(f)) * ux + (iy - 2 * py(e) + py(f)) * uy;
      const best = (2 * B - A - C) / 6;
      d[i] = best < lo ? lo : best > half ? half : best;
    }
}

export function raceLine(spec: LineSpec): RaceLine {
  const coarse = Math.max(8, Math.round(spec.len / (STEP * 2 ** (LEVELS - 1))));
  let n = coarse;
  let d = new Float64Array(n);
  let cx = new Float64Array(0);
  let cy = new Float64Array(0);
  let nx = new Float64Array(0);
  let ny = new Float64Array(0);
  for (let level = 0; level < LEVELS; level++) {
    if (level > 0) {
      const finer = new Float64Array(n * 2);
      for (let i = 0; i < n; i++) {
        finer[2 * i] = d[i] ?? 0;
        finer[2 * i + 1] = ((d[i] ?? 0) + (d[(i + 1) % n] ?? 0)) / 2;
      }
      d = finer;
      n *= 2;
    }
    cx = new Float64Array(n);
    cy = new Float64Array(n);
    nx = new Float64Array(n);
    ny = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = (i / n) * spec.len;
      const [x0, y0] = pathPos(spec.path, s, 0);
      const [x1, y1] = pathPos(spec.path, s, 1);
      cx[i] = x0;
      cy[i] = y0;
      nx[i] = x1 - x0;
      ny[i] = y1 - y0;
    }
    relax(cx, cy, nx, ny, d, -(spec.inside ?? spec.half), spec.half, level === 0 ? 3000 : 700);
  }
  const ds = spec.len / n;
  const X = new Float64Array(n);
  const Y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    X[i] = (cx[i] ?? 0) + (nx[i] ?? 0) * (d[i] ?? 0);
    Y[i] = (cy[i] ?? 0) + (ny[i] ?? 0) * (d[i] ?? 0);
  }
  // Curvature from three points a couple of samples apart, then evened out.
  const raw = new Float64Array(n);
  const span = 2;
  for (let i = 0; i < n; i++) {
    const a = (i + n - span) % n;
    const b = (i + span) % n;
    const ax = (X[i] ?? 0) - (X[a] ?? 0);
    const ay = (Y[i] ?? 0) - (Y[a] ?? 0);
    const bx = (X[b] ?? 0) - (X[i] ?? 0);
    const by = (Y[b] ?? 0) - (Y[i] ?? 0);
    const chord = Math.hypot((X[b] ?? 0) - (X[a] ?? 0), (Y[b] ?? 0) - (Y[a] ?? 0));
    const den = Math.hypot(ax, ay) * Math.hypot(bx, by) * chord;
    raw[i] = den > 1e-9 ? (2 * (ax * by - ay * bx)) / den : 0;
  }
  const k = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = -2; j <= 2; j++) sum += raw[(i + j + n) % n] ?? 0;
    k[i] = sum / 5;
  }
  const seg = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n;
    seg[i] = Math.hypot((X[e] ?? 0) - (X[i] ?? 0), (Y[e] ?? 0) - (Y[i] ?? 0));
  }
  const vc = new Float64Array(n);
  const v = new Float64Array(n);
  const hill = spec.hill ?? null;
  const g = spec.gravity ?? 9.8;
  const feel = spec.feel ?? 1;
  const rise = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const s = (i / n) * spec.len;
    rise[i] = g * feel * slopeAt(hill, s);
    // Grip times the load, which rises with speed² in a dip and falls over a crest.
    const ug = spec.use * spec.grip * (spec.gripAt ? spec.gripAt(i * ds, d[i] ?? 0) : 1);
    const bend = Math.max(Math.abs(k[i] ?? 0), 1e-5) - (ug * feel * curvAt(hill, s)) / g;
    let w2 = bend > 1e-5 ? ug / bend : 1e8;
    // The load is held between the sim's bounds (CHASE.hills), as the race does.
    const load = 1 + (w2 * feel * curvAt(hill, s)) / g;
    const kk = Math.max(Math.abs(k[i] ?? 0), 1e-5);
    if (load > (spec.loadMax ?? 9)) w2 = (ug * (spec.loadMax ?? 9)) / kk;
    else if (load < (spec.loadMin ?? 0)) w2 = (ug * (spec.loadMin ?? 0)) / kk;
    vc[i] = Math.sqrt(w2);
    v[i] = Math.min(vc[i] ?? 0, spec.vmax);
  }
  // Twice round so the lap joins up: brake for what's ahead, then pull away from what's behind.
  for (let j = 2 * n - 1; j >= 0; j--) {
    const i = j % n;
    const e = (i + 1) % n;
    v[i] = Math.min(
      v[i] ?? 0,
      Math.sqrt((v[e] ?? 0) ** 2 + 2 * Math.max(1, spec.brake + (rise[i] ?? 0)) * (seg[i] ?? ds)),
    );
  }
  for (let j = 0; j < 2 * n; j++) {
    const i = j % n;
    const e = (i + 1) % n;
    const a = v[i] ?? 0;
    const pull = spec.a0 * Math.max(0.05, 1 - (a / spec.vmax) ** 2) - (rise[i] ?? 0);
    v[e] = Math.min(v[e] ?? 0, Math.sqrt(Math.max(1, a * a + 2 * pull * (seg[i] ?? ds))));
  }
  let lap = 0;
  for (let i = 0; i < n; i++) lap += (seg[i] ?? ds) / Math.max(v[i] ?? 1, 1);
  // Slow corners: the low points of the speed trace that are well under top speed.
  const apexDist = new Float64Array(n);
  const apexV = new Float64Array(n);
  const apexSide = new Int8Array(n);
  const slow = spec.vmax * 0.8;
  const isApex = (i: number) => {
    const a = v[i] ?? 0;
    return a < slow && a <= (v[(i + n - 1) % n] ?? 0) && a < (v[(i + 1) % n] ?? 0);
  };
  let next = -1;
  for (let j = 2 * n - 1; j >= 0; j--) {
    const i = j % n;
    if (isApex(i)) next = j;
    if (j < n) {
      const at = next < 0 ? -1 : next % n;
      apexDist[i] = at < 0 ? 1e9 : (next - j) * ds;
      apexV[i] = at < 0 ? spec.vmax : (v[at] ?? spec.vmax);
      // `d` grows to the right of travel, so a left turn's inside is the low side.
      apexSide[i] = at < 0 ? 1 : (k[at] ?? 0) > 0 ? -1 : 1;
    }
  }
  return { n, ds, d, k, vc, v, apexDist, apexV, apexSide, lap };
}

/** A value from one of the line's arrays at `s`, between samples. */
export function sample(line: RaceLine, arr: Float64Array, s: number): number {
  const f = s / line.ds;
  const i = Math.floor(f);
  const u = f - i;
  const a = arr[((i % line.n) + line.n) % line.n] ?? 0;
  const b = arr[(((i + 1) % line.n) + line.n) % line.n] ?? 0;
  return a + (b - a) * u;
}
/** The sample index at `s`. */
export function indexAt(line: RaceLine, s: number): number {
  const i = Math.floor(s / line.ds) % line.n;
  return i < 0 ? i + line.n : i;
}
