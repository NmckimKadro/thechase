/**
 * The chase view's cars: one 3D body per series, in the house style (chunky
 * shapes, flat sponsor paint, a thick black ink outline from a back-faced hull
 * a little bigger than the body). Art only: every body sits on the sim's
 * 5 × 2 footprint, nose toward +x, roof up +y, the right side toward +z.
 *
 * - Regional tour (`stock`): the classic stock car. Tall boxy greenhouse,
 *   notchback trunk, chrome bumpers, square lamps, a short spoiler and the old
 *   number roundel on the doors and roof.
 * - Truck Series (`truck`): a boxy pickup. Tall cab, flat hood, open bed with
 *   a tailgate, a spoiler on the gate and tall corner lights.
 * - National (`national`): a traditional stock car made modern. Lower, wedge
 *   nose, sloped fastback glass, a splitter, side skirts, slim lamps, a taller
 *   spoiler.
 * - Premier (`premier`): low and wide with a pinched waist and flared wheel
 *   arches, a long raked fastback, a black spoiler with end plates, a
 *   full-width light bar and a diffuser.
 *
 * Makes are made up (Crestline, Pioneer, Kaze, Dash): no body copies a real
 * car's face or badge.
 */
import * as T from 'three';
import type { CarClass } from '../data/car-class';
import { font } from '../ui/tokens';
import { CHASE3D as K } from '../render/palette';

export type CarBody = CarClass['id'];

/** How a car is painted. */
export interface CarLook {
  primary: string;
  secondary: string;
  /** The number shown on it. */
  num: string;
}

interface Geo {
  p: number[];
  c: number[];
  i: number[];
}
type V3 = readonly [number, number, number];

/** One end of a block: bottom at `x`, top at `xt` (a slope), half widths at the bottom and top. */
interface End {
  x: number;
  xt?: number;
  y0: number;
  y1: number;
  w0: number;
  w1?: number;
}

const newGeo = (): Geo => ({ p: [], c: [], i: [] });

/** A quad from four corners in order, wound to face away from `mid`. */
function face(g: Geo, q: V3[], mid: V3, col: T.Color): void {
  const [a, b, c] = q as [V3, V3, V3];
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  let fx = 0;
  let fy = 0;
  let fz = 0;
  for (const p of q) {
    fx += p[0] / 4;
    fy += p[1] / 4;
    fz += p[2] / 4;
  }
  const out = nx * (fx - mid[0]) + ny * (fy - mid[1]) + nz * (fz - mid[2]) >= 0;
  const pts = out ? q : [q[0], q[3], q[2], q[1]];
  const n = g.p.length / 3;
  for (const p of pts as V3[]) {
    g.p.push(p[0], p[1], p[2]);
    g.c.push(col.r, col.g, col.b);
  }
  g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
}

/** A six-sided block between a rear and a front end: slopes, tapers and wedges. */
function block(g: Geo, r: End, f: End, col: string): void {
  const corners = (e: End): V3[] => {
    const xt = e.xt ?? e.x;
    const w1 = e.w1 ?? e.w0;
    return [
      [e.x, e.y0, -e.w0],
      [e.x, e.y0, e.w0],
      [xt, e.y1, w1],
      [xt, e.y1, -w1],
    ];
  };
  const [rb0, rb1, rt1, rt0] = corners(r) as [V3, V3, V3, V3];
  const [fb0, fb1, ft1, ft0] = corners(f) as [V3, V3, V3, V3];
  const all = [rb0, rb1, rt1, rt0, fb0, fb1, ft1, ft0];
  const mid: V3 = [
    all.reduce((s, p) => s + p[0], 0) / 8,
    all.reduce((s, p) => s + p[1], 0) / 8,
    all.reduce((s, p) => s + p[2], 0) / 8,
  ];
  const c = new T.Color(col);
  face(g, [rb0, rb1, rt1, rt0], mid, c);
  face(g, [fb0, fb1, ft1, ft0], mid, c);
  face(g, [rb0, fb0, fb1, rb1], mid, c);
  face(g, [rt0, rt1, ft1, ft0], mid, c);
  face(g, [rb0, rt0, ft0, fb0], mid, c);
  face(g, [rb1, fb1, ft1, rt1], mid, c);
}

/** A block moved sideways by `cz`. */
function shifted(g: Geo, r: End, f: End, col: string, cz: number): void {
  if (cz === 0) {
    block(g, r, f, col);
    return;
  }
  const h = newGeo();
  block(h, r, f, col);
  const n = g.p.length / 3;
  g.p.push(...h.p.map((v, k) => (k % 3 === 2 ? v + cz : v)));
  g.c.push(...h.c);
  g.i.push(...h.i.map((i) => i + n));
}

/** A plain box: center and size. */
function box(
  g: Geo,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  col: string,
): void {
  const e = (x: number): End => ({ x, y0: cy - sy / 2, y1: cy + sy / 2, w0: sz / 2 });
  shifted(g, e(cx - sx / 2), e(cx + sx / 2), col, cz);
}

/** The same block, pushed out by the outline width, for the ink hull. */
function grow(e: End, dx: number, m: number): End {
  return {
    x: e.x + dx,
    xt: (e.xt ?? e.x) + dx,
    y0: Math.max(0.02, e.y0 - m),
    y1: e.y1 + m,
    w0: e.w0 + m,
    w1: (e.w1 ?? e.w0) + m,
  };
}

/** The outline width, track units. */
const INK = 0.085;

/** A painted block that also gets an ink outline. */
function inked(g: Geo, hull: Geo, r: End, f: End, col: string): void {
  block(g, r, f, col);
  block(hull, grow(r, -INK, INK), grow(f, INK, INK), K.ink);
}

/** A painted block moved sideways by `cz`, with its outline. */
function inkedAt(g: Geo, hull: Geo, r: End, f: End, col: string, cz: number): void {
  shifted(g, r, f, col, cz);
  shifted(hull, grow(r, -INK, INK), grow(f, INK, INK), K.ink, cz);
}

/** Where the numbers go: a square on each door and the roof, a wide panel on the tail. */
interface Decals {
  /** Door: center x, center y, size (square), half width of the body there. */
  door: [number, number, number, number];
  /** Roof: center x, height, size (square). */
  roof: [number, number, number];
  /** Tail: x, center y, width, height. */
  tail: [number, number, number, number];
  /** The old number roundel: a white disc behind the number. */
  roundel: boolean;
}

interface Built {
  g: Geo;
  hull: Geo;
  decals: Decals;
}

/** Four wheels: tire blocks with the rim showing on the outside. */
function wheels(g: Geo, x: number, w: number, d: number, tw: number, rim: string, hub = 0.5): void {
  for (const sx of [x, -x])
    for (const sz of [1, -1]) {
      box(g, sx, d / 2, sz * (w - tw / 2), d, d, tw, K.tire);
      box(g, sx, d / 2, sz * (w + 0.005), d * hub, d * hub, 0.02, rim);
    }
}

/** Regional tour: the classic stock car. */
function stock(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  // Body: tall, flat-sided, square at both ends.
  inked(
    g,
    hull,
    { x: -2.42, y0: 0.2, y1: 0.86, w0: 0.97 },
    { x: 2.4, y0: 0.2, y1: 0.82, w0: 0.97 },
    a,
  );
  // Greenhouse: tall, upright glass, a notch at the trunk.
  inked(
    g,
    hull,
    { x: -1.3, xt: -0.95, y0: 0.86, y1: 1.46, w0: 0.86, w1: 0.72 },
    { x: 0.75, xt: 0.2, y0: 0.84, y1: 1.46, w0: 0.86, w1: 0.72 },
    K.glass,
  );
  // Roof panel and the pillars, in paint.
  block(g, { x: -0.97, y0: 1.4, y1: 1.49, w0: 0.73 }, { x: 0.22, y0: 1.4, y1: 1.49, w0: 0.73 }, a);
  block(
    g,
    { x: -1.32, xt: -0.97, y0: 0.86, y1: 1.47, w0: 0.87, w1: 0.73 },
    { x: -1.1, xt: -0.85, y0: 0.86, y1: 1.47, w0: 0.87, w1: 0.73 },
    a,
  );
  // Hood stripes by car.
  if (style === 0) {
    box(g, 1.55, 0.84, 0.32, 1.6, 0.04, 0.26, b);
    box(g, 1.55, 0.84, -0.32, 1.6, 0.04, 0.26, b);
  } else if (style === 1) box(g, 1.55, 0.84, 0, 1.6, 0.04, 0.66, b);
  else box(g, 1.9, 0.84, 0, 0.9, 0.04, 1.95, b);
  // A belt stripe down each side.
  for (const z of [1, -1]) box(g, 0, 0.8, z * 0.975, 4.7, 0.07, 0.02, b);
  // Short spoiler on the trunk lip.
  inked(
    g,
    hull,
    { x: -2.44, y0: 0.84, y1: 1.1, w0: 0.94 },
    { x: -2.36, y0: 0.84, y1: 1.1, w0: 0.94 },
    a,
  );
  // Chrome bumpers, grille, square lamps.
  inked(
    g,
    hull,
    { x: -2.56, y0: 0.22, y1: 0.42, w0: 0.95 },
    { x: -2.42, y0: 0.22, y1: 0.42, w0: 0.95 },
    K.chrome,
  );
  inked(
    g,
    hull,
    { x: 2.4, y0: 0.22, y1: 0.42, w0: 0.95 },
    { x: 2.55, y0: 0.22, y1: 0.42, w0: 0.95 },
    K.chrome,
  );
  box(g, 2.41, 0.6, 0, 0.04, 0.26, 1.0, K.ink);
  for (const z of [0.78, 0.55, -0.55, -0.78]) box(g, 2.425, 0.6, z, 0.03, 0.18, 0.18, K.lamp);
  for (const z of [0.8, -0.8]) box(g, -2.43, 0.62, z, 0.03, 0.2, 0.28, K.tail);
  wheels(g, 1.55, 0.98, 0.8, 0.3, K.chrome);
  return {
    g,
    hull,
    decals: {
      door: [-0.15, 0.56, 0.6, 0.97],
      roof: [-0.37, 1.49, 0.88],
      tail: [-2.425, 0.62, 1.0, 0.34],
      roundel: true,
    },
  };
}

/** Truck Series: a boxy pickup. */
function truck(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  // Front end and doors to the back of the cab: tall and square.
  inked(
    g,
    hull,
    { x: -0.62, y0: 0.24, y1: 0.98, w0: 0.98 },
    { x: 2.42, y0: 0.24, y1: 0.95, w0: 0.98 },
    a,
  );
  // The bed: an ink-lined box, then its floor and walls in paint.
  block(
    hull,
    grow({ x: -2.4, y0: 0.24, y1: 1.0, w0: 0.98 }, -INK, INK),
    grow({ x: -0.62, y0: 0.24, y1: 1.0, w0: 0.98 }, INK, INK),
    K.ink,
  );
  block(g, { x: -2.4, y0: 0.24, y1: 0.7, w0: 0.98 }, { x: -0.62, y0: 0.24, y1: 0.7, w0: 0.98 }, a);
  block(
    g,
    { x: -2.3, y0: 0.7, y1: 0.72, w0: 0.86 },
    { x: -0.7, y0: 0.7, y1: 0.72, w0: 0.86 },
    K.bed,
  );
  for (const z of [0.93, -0.93]) box(g, -1.5, 0.85, z, 1.8, 0.3, 0.1, a);
  box(g, -0.67, 0.85, 0, 0.1, 0.3, 1.96, a);
  // Tailgate, with a spoiler on top of it.
  box(g, -2.35, 0.85, 0, 0.1, 0.3, 1.96, a);
  inked(
    g,
    hull,
    { x: -2.44, y0: 1.0, y1: 1.16, w0: 0.96 },
    { x: -2.38, y0: 1.0, y1: 1.16, w0: 0.96 },
    K.ink,
  );
  // Cab: tall and upright.
  inked(
    g,
    hull,
    { x: -0.62, y0: 0.96, y1: 1.72, w0: 0.9, w1: 0.82 },
    { x: 1.0, xt: 0.62, y0: 0.94, y1: 1.72, w0: 0.9, w1: 0.82 },
    K.glass,
  );
  block(
    g,
    { x: -0.62, y0: 1.66, y1: 1.75, w0: 0.83 },
    { x: 0.64, y0: 1.66, y1: 1.75, w0: 0.83 },
    a,
  );
  block(
    g,
    { x: -0.64, y0: 0.96, y1: 1.73, w0: 0.91, w1: 0.83 },
    { x: -0.44, y0: 0.96, y1: 1.73, w0: 0.91, w1: 0.83 },
    a,
  );
  // Hood stripes by truck.
  if (style === 0) {
    box(g, 1.7, 0.96, 0.32, 1.4, 0.04, 0.26, b);
    box(g, 1.7, 0.96, -0.32, 1.4, 0.04, 0.26, b);
  } else if (style === 1) box(g, 1.7, 0.96, 0, 1.4, 0.04, 0.66, b);
  else box(g, 2.05, 0.96, 0, 0.75, 0.04, 1.97, b);
  // Fender flares over the wheels, a big grille, square lamps.
  for (const x of [1.6, -1.6])
    for (const z of [1, -1]) box(g, x, 0.62, z * 0.99, 1.05, 0.16, 0.06, b);
  box(g, 2.43, 0.62, 0, 0.04, 0.44, 1.2, K.ink);
  for (const y of [0.52, 0.72]) box(g, 2.45, y, 0, 0.03, 0.05, 1.1, K.chrome);
  for (const z of [0.82, -0.82]) box(g, 2.43, 0.7, z, 0.03, 0.22, 0.26, K.lamp);
  inked(
    g,
    hull,
    { x: 2.4, y0: 0.18, y1: 0.36, w0: 0.97 },
    { x: 2.56, y0: 0.18, y1: 0.36, w0: 0.97 },
    K.ink,
  );
  // Tall corner lights on the gate.
  for (const z of [0.86, -0.86]) box(g, -2.415, 0.72, z, 0.03, 0.42, 0.16, K.tail);
  wheels(g, 1.6, 0.98, 0.9, 0.32, K.rim);
  return {
    g,
    hull,
    decals: {
      door: [0.15, 0.6, 0.7, 0.98],
      roof: [0.0, 1.75, 0.95],
      tail: [-2.415, 0.66, 1.2, 0.38],
      roundel: false,
    },
  };
}

/** National: a traditional stock car, made modern. */
function national(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  // Body: lower, with a wedge to the nose.
  inked(
    g,
    hull,
    { x: -2.44, y0: 0.18, y1: 0.78, w0: 0.98 },
    { x: 2.5, xt: 2.2, y0: 0.18, y1: 0.62, w0: 0.98, w1: 0.94 },
    a,
  );
  // Fastback glass: a long slope from the roof to the deck.
  inked(
    g,
    hull,
    { x: -2.0, xt: -0.9, y0: 0.76, y1: 1.3, w0: 0.88, w1: 0.68 },
    { x: 0.95, xt: 0.1, y0: 0.7, y1: 1.3, w0: 0.88, w1: 0.68 },
    K.glass,
  );
  block(
    g,
    { x: -0.92, y0: 1.24, y1: 1.33, w0: 0.69 },
    { x: 0.12, y0: 1.24, y1: 1.33, w0: 0.69 },
    a,
  );
  // Hood stripes by car, on the sloped hood.
  const hood = (z: number, w: number, x0 = 1.0): void => {
    const k = (2.2 - x0) / 1.2;
    shifted(
      g,
      { x: x0, y0: 0.62 + 0.08 * k, y1: 0.645 + 0.08 * k, w0: w / 2 },
      { x: 2.2, y0: 0.62, y1: 0.645, w0: w / 2 },
      b,
      z,
    );
  };
  if (style === 0) for (const z of [0.32, -0.32]) hood(z, 0.26);
  else if (style === 1) hood(0, 0.66);
  else hood(0, 1.86, 1.7);
  // A sweep of the second color low on each side.
  for (const z of [1, -1]) box(g, -0.2, 0.3, z * 0.985, 2.1, 0.14, 0.02, b);
  // Taller spoiler.
  inked(
    g,
    hull,
    { x: -2.46, y0: 0.76, y1: 1.12, w0: 0.95 },
    { x: -2.38, y0: 0.76, y1: 1.12, w0: 0.95 },
    a,
  );
  // Splitter and side skirts.
  inked(
    g,
    hull,
    { x: 2.3, y0: 0.12, y1: 0.18, w0: 0.97 },
    { x: 2.62, y0: 0.12, y1: 0.18, w0: 0.97 },
    K.ink,
  );
  for (const z of [1, -1]) box(g, 0, 0.17, z * 0.99, 2.0, 0.1, 0.05, K.ink);
  // Slim lamps front and back.
  box(g, 2.46, 0.36, 0, 0.04, 0.12, 1.0, K.ink);
  for (const z of [0.68, -0.68]) box(g, 2.37, 0.6, z, 0.12, 0.06, 0.4, K.lamp);
  for (const z of [0.68, -0.68]) box(g, -2.45, 0.68, z, 0.03, 0.08, 0.5, K.tail);
  // Front fenders stand a little proud of the hood.
  for (const z of [0.8, -0.8])
    shifted(
      g,
      { x: 0.95, y0: 0.18, y1: 0.76, w0: 0.18 },
      { x: 2.2, y0: 0.18, y1: 0.66, w0: 0.18 },
      a,
      z,
    );
  wheels(g, 1.55, 0.98, 0.74, 0.3, K.rim);
  return {
    g,
    hull,
    decals: {
      door: [-0.2, 0.48, 0.62, 0.98],
      roof: [-0.4, 1.33, 0.82],
      tail: [-2.445, 0.44, 1.0, 0.36],
      roundel: false,
    },
  };
}

/** Premier: low, wide and sleek. */
function premier(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  // Body: low with a pinched waist; the nose slopes away.
  inked(
    g,
    hull,
    { x: -2.48, y0: 0.14, y1: 0.66, w0: 0.92 },
    { x: 2.52, xt: 2.1, y0: 0.14, y1: 0.46, w0: 0.92, w1: 0.86 },
    a,
  );
  // Flared wheel arches, wider than the waist: the front ones follow the hood down.
  for (const z of [0.8, -0.8])
    shifted(
      g,
      { x: 0.98, y0: 0.16, y1: 0.72, w0: 0.2, w1: 0.16 },
      { x: 2.2, y0: 0.16, y1: 0.6, w0: 0.2, w1: 0.16 },
      a,
      z,
    );
  for (const z of [0.8, -0.8])
    inkedAt(
      g,
      hull,
      { x: -2.18, y0: 0.16, y1: 0.74, w0: 0.2, w1: 0.16 },
      { x: -0.98, y0: 0.16, y1: 0.72, w0: 0.2, w1: 0.16 },
      a,
      z,
    );
  // A long, raked fastback canopy.
  inked(
    g,
    hull,
    { x: -2.25, xt: -0.75, y0: 0.66, y1: 1.08, w0: 0.84, w1: 0.56 },
    { x: 1.05, xt: -0.05, y0: 0.6, y1: 1.08, w0: 0.84, w1: 0.56 },
    K.glass,
  );
  block(
    g,
    { x: -0.77, y0: 1.02, y1: 1.11, w0: 0.57 },
    { x: -0.03, y0: 1.02, y1: 1.11, w0: 0.57 },
    a,
  );
  // Hood: a center stripe or a nose in the second color, and two vents.
  if (style === 1)
    block(
      g,
      { x: 1.05, y0: 0.58, y1: 0.605, w0: 0.3 },
      { x: 2.1, y0: 0.46, y1: 0.485, w0: 0.3 },
      b,
    );
  else if (style === 2)
    block(
      g,
      { x: 1.75, y0: 0.5, y1: 0.525, w0: 0.88 },
      { x: 2.1, y0: 0.46, y1: 0.485, w0: 0.88 },
      b,
    );
  else for (const z of [0.36, -0.36]) box(g, 1.55, 0.59, z, 0.9, 0.03, 0.16, b);
  for (const z of [0.6, -0.6]) box(g, 1.25, 0.6, z, 0.4, 0.05, 0.2, K.ink);
  // Arches in the second color.
  for (const x of [1.58, -1.58])
    for (const z of [1, -1]) box(g, x, 0.55, z * 1.0, 1.15, 0.06, 0.02, b);
  // Black spoiler with end plates, a diffuser, a splitter.
  inked(
    g,
    hull,
    { x: -2.52, y0: 0.66, y1: 0.98, w0: 0.98 },
    { x: -2.42, y0: 0.66, y1: 0.98, w0: 0.98 },
    K.ink,
  );
  for (const z of [0.98, -0.98]) box(g, -2.4, 0.84, z, 0.34, 0.34, 0.04, K.ink);
  inked(
    g,
    hull,
    { x: -2.62, y0: 0.06, y1: 0.2, w0: 0.92 },
    { x: -2.46, y0: 0.06, y1: 0.2, w0: 0.92 },
    K.ink,
  );
  for (const z of [-0.6, -0.2, 0.2, 0.6]) box(g, -2.58, 0.13, z, 0.12, 0.14, 0.04, K.rim);
  inked(
    g,
    hull,
    { x: 2.35, y0: 0.08, y1: 0.14, w0: 0.98 },
    { x: 2.7, y0: 0.08, y1: 0.14, w0: 0.98 },
    K.ink,
  );
  // A light bar across the tail; thin lamps in the nose.
  box(g, -2.485, 0.56, 0, 0.03, 0.07, 1.6, K.tail);
  for (const z of [0.62, -0.62]) box(g, 2.3, 0.5, z, 0.14, 0.04, 0.42, K.lamp);
  wheels(g, 1.58, 1.0, 0.7, 0.34, K.rim, 0.55);
  wheels(g, 1.58, 1.01, 0.7, 0.34, K.lug, 0.2);
  return {
    g,
    hull,
    decals: {
      door: [-0.2, 0.42, 0.52, 0.92],
      roof: [-0.4, 1.11, 0.64],
      tail: [-2.485, 0.36, 0.8, 0.28],
      roundel: false,
    },
  };
}

const BUILD: Record<CarBody, (a: string, b: string, style: number) => Built> = {
  stock,
  truck,
  national,
  premier,
};

function geoMesh(g: Geo, mat: T.Material): T.Mesh {
  const b = new T.BufferGeometry();
  b.setAttribute('position', new T.Float32BufferAttribute(g.p, 3));
  b.setAttribute('color', new T.Float32BufferAttribute(g.c, 3));
  b.setIndex(g.i);
  b.computeVertexNormals();
  return new T.Mesh(b, mat);
}

export const bodyMat = new T.MeshLambertMaterial({ vertexColors: true });
export const hullMat = new T.MeshBasicMaterial({ color: K.ink, side: T.BackSide });
export const shadowMat = new T.MeshBasicMaterial({
  color: K.ink,
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

/** The numbers' texture: a square door number on the left half, the tail number on the right. */
function numberTexture(look: CarLook, roundel: boolean, tailAspect: number): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d');
  if (x) {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (roundel) {
      x.fillStyle = K.roundel;
      x.strokeStyle = K.ink;
      x.lineWidth = 6;
      x.beginPath();
      x.arc(64, 64, 58, 0, Math.PI * 2);
      x.fill();
      x.stroke();
      x.fillStyle = K.ink;
    } else x.fillStyle = look.secondary;
    x.font = `${look.num.length > 2 ? 78 : 104}px ${font.display}`;
    x.fillText(look.num, 64, 70);
    // The tail strip is 128 wide and 128 / aspect tall, centered on the right half.
    const th = 128 / tailAspect;
    x.fillStyle = look.secondary;
    x.font = `${Math.round(th * 1.6)}px ${font.display}`;
    x.fillText(look.num, 192, 64 + th * 0.06);
  }
  const t = new T.CanvasTexture(c);
  t.anisotropy = 2;
  return t;
}

/** One car in the series' body, painted in the sponsor's colors, numbered on doors, roof and tail. */
export function carObject(look: CarLook, body: CarBody, style: number): T.Group {
  const grp = new T.Group();
  const { g, hull, decals } = BUILD[body](look.primary, look.secondary, style);
  grp.add(geoMesh(g, bodyMat));
  grp.add(geoMesh(hull, hullMat));
  const at: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const q = (p: V3, u: V3, v: V3, u0: number, u1: number, v0: number, v1: number) => {
    const n = at.length / 3;
    at.push(
      p[0],
      p[1],
      p[2],
      p[0] + u[0],
      p[1] + u[1],
      p[2] + u[2],
      p[0] + u[0] + v[0],
      p[1] + u[1] + v[1],
      p[2] + u[2] + v[2],
      p[0] + v[0],
      p[1] + v[1],
      p[2] + v[2],
    );
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const [dx, dy, ds, dw] = decals.door;
  const h = ds / 2;
  const z = dw + 0.012;
  // Doors: read front to back on each side.
  q([dx - h, dy - h, z], [ds, 0, 0], [0, ds, 0], 0, 0.5, 0, 1);
  q([dx + h, dy - h, -z], [-ds, 0, 0], [0, ds, 0], 0, 0.5, 0, 1);
  // Roof: reads from the right side, like the real thing.
  const [rx, ry, rs] = decals.roof;
  q([rx - rs / 2, ry + 0.012, rs / 2], [rs, 0, 0], [0, 0, -rs], 0, 0.5, 0, 1);
  // Tail.
  const [tx, ty, tw, th] = decals.tail;
  const tv = th / tw / 2;
  q([tx - 0.012, ty - th / 2, -tw / 2], [0, 0, tw], [0, th, 0], 0.5, 1, 0.5 - tv, 0.5 + tv);
  const ng = new T.BufferGeometry();
  ng.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  ng.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  ng.setIndex(idx);
  ng.computeVertexNormals();
  grp.add(
    new T.Mesh(
      ng,
      new T.MeshLambertMaterial({
        alphaTest: 0.5,
        map: numberTexture(look, decals.roundel, decals.tail[2] / decals.tail[3]),
      }),
    ),
  );
  const sh = new T.Mesh(new T.PlaneGeometry(5.8, 2.7), shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  grp.add(sh);
  grp.matrixAutoUpdate = false;
  return grp;
}
