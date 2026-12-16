/**
 * Hills: the height of the road along the lap, for the race and the view.
 * Pure, like sim.ts. A track's real heights (src/data/elevation.ts) are
 * stretched round the game's lap on a smooth closed curve, sampled every
 * couple of meters with the slope and the bend over a crest or through a dip.
 */

export interface Hill {
  /** Samples round the lap and the spacing between them. */
  n: number;
  ds: number;
  /** Height above the lowest point, meters. */
  h: Float32Array;
  /** Rise per meter along the lap (0.05 is a 5% climb). */
  slope: Float32Array;
  /** How the road bends up and down, 1/m: positive in a dip (the car is pressed down), negative over a crest (it goes light). */
  curv: Float32Array;
}

const STEP = 2;

/**
 * The hill for a lap of `len` game meters from `heights` (real meters, evenly
 * spaced round an outline `realLen` meters long), heights times `scale` on top
 * of the game's own shrink so the grades are the real ones times `scale`.
 */
export function hillProfile(
  heights: readonly number[],
  realLen: number,
  len: number,
  scale: number,
): Hill {
  const m = heights.length;
  const k = (len / realLen) * scale;
  // Even out the survey's 30 m pixels: twice round with a 1-2-1 filter.
  let src = heights.map((v) => v * k);
  for (let pass = 0; pass < 2; pass++)
    src = src.map((v, i) => ((src[(i + m - 1) % m] ?? v) + 2 * v + (src[(i + 1) % m] ?? v)) / 4);
  const n = Math.max(8, Math.round(len / STEP));
  const ds = len / n;
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Closed Catmull-Rom through the survey points.
    const x = (i / n) * m;
    const j = Math.floor(x);
    const u = x - j;
    const p0 = src[(j + m - 1) % m] ?? 0;
    const p1 = src[j % m] ?? 0;
    const p2 = src[(j + 1) % m] ?? 0;
    const p3 = src[(j + 2) % m] ?? 0;
    h[i] =
      0.5 *
      (2 * p1 +
        (-p0 + p2) * u +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u +
        (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  }
  let low = Infinity;
  for (const v of h) low = Math.min(low, v);
  for (let i = 0; i < n; i++) h[i] = (h[i] ?? 0) - low;
  // Slope and bend over a few meters either side, so a car feels the hill, not the samples.
  const w = Math.max(1, Math.round(8 / ds));
  const slope = new Float32Array(n);
  for (let i = 0; i < n; i++)
    slope[i] = ((h[(i + w) % n] ?? 0) - (h[(i - w + n) % n] ?? 0)) / (2 * w * ds);
  const curv = new Float32Array(n);
  for (let i = 0; i < n; i++)
    curv[i] = ((slope[(i + w) % n] ?? 0) - (slope[(i - w + n) % n] ?? 0)) / (2 * w * ds);
  return { n, ds, h, slope, curv };
}

function at(hill: Hill, arr: Float32Array, s: number): number {
  const x = s / hill.ds;
  const f = Math.floor(x);
  const u = x - f;
  const i = ((f % hill.n) + hill.n) % hill.n;
  const a = arr[i] ?? 0;
  const b = arr[(i + 1) % hill.n] ?? 0;
  return a + (b - a) * u;
}
/** The road's height at `s`, meters (0 on a flat track). */
export function hAt(hill: Hill | null, s: number): number {
  return hill ? at(hill, hill.h, s) : 0;
}
/** The grade at `s`: rise per meter. */
export function slopeAt(hill: Hill | null, s: number): number {
  return hill ? at(hill, hill.slope, s) : 0;
}
/** The vertical bend at `s`, 1/m: positive in a dip, negative over a crest. */
export function curvAt(hill: Hill | null, s: number): number {
  return hill ? at(hill, hill.curv, s) : 0;
}
/**
 * How hard the tires are pressed down at speed `v` (1 on the flat): lighter over a crest,
 * heavier in a dip. `feel` is the share of the drawn hill the car feels.
 */
export function loadAt(
  hill: Hill | null,
  s: number,
  v: number,
  g: number,
  feel: number,
  lo: number,
  hi: number,
): number {
  if (!hill) return 1;
  const k = 1 + (v * v * feel * curvAt(hill, s)) / g;
  return k < lo ? lo : k > hi ? hi : k;
}
