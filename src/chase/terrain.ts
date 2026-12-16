/**
 * The ground round a hilly road course: a grid that follows the road's height
 * next to it and settles to the lowest ground far off, so the hills read as
 * land, not a road on stilts. Built once per race; flat tracks keep the plain
 * ground plane.
 */
import * as T from 'three';
import { hAt } from './hills';
import { pos, type ChaseTrack } from './sim';

/** Centerline points every few meters with the road's height there. */
interface Samples {
  x: Float32Array;
  y: Float32Array;
  h: Float32Array;
}
const SAMPLE = 6;
/** How far off the track the ground has settled to the lowest point, meters. */
const SETTLE = 140;
/** The grid's spacing and how far it reaches past the track. */
const CELL = 10;
const REACH = 320;
/** The ground sits this far under the road so it never shows through. */
const UNDER = 0.3;

const cache = new WeakMap<ChaseTrack, Samples>();
function samplesOf(t: ChaseTrack): Samples {
  const had = cache.get(t);
  if (had) return had;
  const n = Math.ceil(t.len / SAMPLE);
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = (i / n) * t.len;
    const p = pos(t, s, 0);
    x[i] = p.x;
    y[i] = p.y;
    h[i] = hAt(t.hill, s);
  }
  const out = { x, y, h };
  cache.set(t, out);
  return out;
}

/** The ground's height at a point (x, y on the track plane): the nearby road's height, fading to 0 far away. */
export function groundAt(t: ChaseTrack, px: number, py: number): number {
  if (!t.hill) return 0;
  const S = samplesOf(t);
  // Inverse distance, steep enough that the nearest stretch of road decides.
  const far = 1 / (SETTLE * SETTLE) ** 2;
  let wsum = far;
  let hsum = 0;
  for (let i = 0; i < S.x.length; i++) {
    const dx = (S.x[i] ?? 0) - px;
    const dy = (S.y[i] ?? 0) - py;
    const q = dx * dx + dy * dy + 4;
    const w = 1 / (q * q);
    wsum += w;
    hsum += w * (S.h[i] ?? 0);
  }
  return hsum / wsum - UNDER;
}

/** The terrain mesh for a hilly track, in world space (x, height, -y). */
export function terrainMesh(t: ChaseTrack, mat: T.Material): T.Mesh {
  const S = samplesOf(t);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < S.x.length; i++) {
    x0 = Math.min(x0, S.x[i] ?? 0);
    x1 = Math.max(x1, S.x[i] ?? 0);
    y0 = Math.min(y0, S.y[i] ?? 0);
    y1 = Math.max(y1, S.y[i] ?? 0);
  }
  x0 -= REACH;
  y0 -= REACH;
  const nx = Math.ceil((x1 + REACH - x0) / CELL);
  const ny = Math.ceil((y1 + REACH - y0) / CELL);
  const at = new Float32Array((nx + 1) * (ny + 1) * 3);
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
  let k = 0;
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++, k++) {
      const x = x0 + i * CELL;
      const y = y0 + j * CELL;
      // The outer ring meets the flat ground plane exactly.
      const edge = i === 0 || j === 0 || i === nx || j === ny;
      at[k * 3] = x;
      at[k * 3 + 1] = edge ? -1 : groundAt(t, x, y);
      at[k * 3 + 2] = -y;
      uv[k * 2] = x / 16;
      uv[k * 2 + 1] = y / 16;
    }
  const idx: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(at, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return new T.Mesh(g, mat);
}
