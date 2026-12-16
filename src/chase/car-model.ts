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
import { ICONS, type LogoIcon } from '../data/logos';
import { font } from '../ui/tokens';
import { CHASE3D as K } from '../render/palette';

export type CarBody = CarClass['id'];

/** How a car is painted. */
export interface CarLook {
  primary: string;
  secondary: string;
  /** The number shown on it. */
  num: string;
  /** The sponsor: its name goes on the spoiler and the windshield banner. */
  name?: string;
  /** The sponsor's logo, on the hood. */
  logo?: LogoIcon;
}

/** A paint color, or a light that glows a little brighter than the paint around it. */
type Paint = string | T.Color;
const tint = (c: Paint): T.Color => (typeof c === 'string' ? new T.Color(c) : c);
const glow = (hex: string, k: number): T.Color => new T.Color(hex).multiplyScalar(k);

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
function block(g: Geo, r: End, f: End, col: Paint): void {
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
  const c = tint(col);
  face(g, [rb0, rb1, rt1, rt0], mid, c);
  face(g, [fb0, fb1, ft1, ft0], mid, c);
  face(g, [rb0, fb0, fb1, rb1], mid, c);
  face(g, [rt0, rt1, ft1, ft0], mid, c);
  face(g, [rb0, rt0, ft0, fb0], mid, c);
  face(g, [rb1, fb1, ft1, rt1], mid, c);
}

/** A block moved sideways by `cz`. */
function shifted(g: Geo, r: End, f: End, col: Paint, cz: number): void {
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
  col: Paint,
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

/** What a decal shows: a slot in the car's decal texture. */
type Slot = 'door' | 'tail' | 'logo' | 'name' | 'banner' | 'sticker' | 'glint' | 'window';

/** A decal: four corners as the reader sees them (bottom left, bottom right, top right, top left). */
interface Decal {
  slot: Slot;
  q: [V3, V3, V3, V3];
}

/** How far a decal sits off the panel under it. */
const OUT = 0.012;

/** A pair of decals, one on each side: centered at x, y, sized w by h, on the panel at ±z. */
function sides(slot: Slot, x: number, y: number, w: number, h: number, z: number): Decal[] {
  const zp = z + OUT;
  const [x0, x1, y0, y1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  return [
    {
      slot,
      q: [
        [x0, y0, zp],
        [x1, y0, zp],
        [x1, y1, zp],
        [x0, y1, zp],
      ],
    },
    {
      slot,
      q: [
        [x1, y0, -zp],
        [x0, y0, -zp],
        [x0, y1, -zp],
        [x1, y1, -zp],
      ],
    },
  ];
}

/** A decal on a rear-facing panel at x, read from behind. */
function rear(slot: Slot, x: number, y: number, w: number, h: number): Decal {
  const xo = x - OUT;
  const [y0, y1] = [y - h / 2, y + h / 2];
  return {
    slot,
    q: [
      [xo, y0, -w / 2],
      [xo, y0, w / 2],
      [xo, y1, w / 2],
      [xo, y1, -w / 2],
    ],
  };
}

/**
 * A decal lying on a hood or deck: from `near` (the text's foot) to `far`, as
 * [x, y] along the car, half width `hw`, read from the front or from behind.
 */
function lying(slot: Slot, near: [number, number], far: [number, number], hw: number): Decal {
  const front = near[0] > far[0];
  const s = front ? 1 : -1;
  const [nx, ny] = near;
  const [fx, fy] = far;
  return {
    slot,
    q: [
      [nx, ny + OUT, s * hw],
      [nx, ny + OUT, -s * hw],
      [fx, fy + OUT, -s * hw],
      [fx, fy + OUT, s * hw],
    ],
  };
}

/** A band across the top of a sloped window (the greenhouse's front or rear end), from t0 to t1 of its height. */
function band(e: End, t0: number, t1: number, slot: Slot = 'banner', inset = 0.03): Decal {
  const xt = e.xt ?? e.x;
  const w1 = e.w1 ?? e.w0;
  const dx = xt - e.x;
  const dy = e.y1 - e.y0;
  const len = Math.hypot(dx, dy);
  // Out of the glass: toward the nose on a windshield, toward the tail on a back window.
  const front = dx < 0;
  const nx = ((front ? dy : -dy) / len) * OUT;
  const ny = ((front ? -dx : dx) / len) * OUT;
  const s = front ? 1 : -1;
  const at = (t: number, side: number): V3 => [
    e.x + dx * t + nx,
    e.y0 + dy * t + ny,
    side * s * (e.w0 + (w1 - e.w0) * t - inset),
  ];
  return { slot, q: [at(t0, 1), at(t0, -1), at(t1, -1), at(t1, 1)] };
}

/** The roof number: reads from the right side, like the real thing. */
function roof(x: number, y: number, size: number): Decal {
  const [x0, x1, h] = [x - size / 2, x + size / 2, size / 2];
  const yo = y + OUT;
  return {
    slot: 'door',
    q: [
      [x0, yo, h],
      [x1, yo, h],
      [x1, yo, -h],
      [x0, yo, -h],
    ],
  };
}

/** Lamps and tail lights glow a little brighter than the paint. */
const LAMP = glow(K.lamp, 1.25);
const TAIL = glow(K.tail, 1.6);

/** A tail light, and its brake light a little bigger and brighter just behind it. */
function lamp(
  g: Geo,
  brake: Geo,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  box(g, x, y, z, sx, sy, sz, TAIL);
  box(brake, x - 0.01, y, z, sx, sy + 0.04, sz + 0.04, BRAKE);
}
const BRAKE = new T.Color(K.brakeLight);

/** The top of the National car's body down the middle, at x: the hood line. */
const nationalHood = (x: number): number => 0.78 - (0.16 * (x + 2.44)) / 4.64;
/** The top of the Premier car's body down the middle, at x. */
const premierHood = (x: number): number => 0.66 - (0.2 * (x + 2.48)) / 4.58;

/**
 * The sky's glint on the side windows: the greenhouse's sides between its rear
 * end `r` and front end `f`, from a0 to a1 of the way forward and t0 to t1 up.
 */
function sideGlass(r: End, f: End, a0: number, a1: number, t0: number, t1: number): Decal[] {
  const corner = (e: End, t: number): [number, number, number] => [
    e.x + ((e.xt ?? e.x) - e.x) * t,
    e.y0 + (e.y1 - e.y0) * t,
    e.w0 + ((e.w1 ?? e.w0) - e.w0) * t,
  ];
  const at = (a: number, t: number, side: number): V3 => {
    const p = corner(r, t);
    const q = corner(f, t);
    return [
      p[0] + (q[0] - p[0]) * a,
      p[1] + (q[1] - p[1]) * a,
      side * (p[2] + (q[2] - p[2]) * a + OUT),
    ];
  };
  return [1, -1].map((s) => ({
    slot: 'glint' as const,
    q: [
      at(s > 0 ? a0 : a1, t0, s),
      at(s > 0 ? a1 : a0, t0, s),
      at(s > 0 ? a1 : a0, t1, s),
      at(s > 0 ? a0 : a1, t1, s),
    ],
  }));
}

/** The glints on a greenhouse: windshield, back window and both sides. */
function glass(r: End, f: End, a0 = 0.08, a1 = 0.92, back = true): Decal[] {
  const out = [band(f, 0.12, 0.74, 'glint'), ...sideGlass(r, f, a0, a1, 0.12, 0.85)];
  if (back) out.push(band(r, 0.12, 0.74, 'glint'));
  return out;
}

interface Built {
  g: Geo;
  hull: Geo;
  /** The brake lights: shown over the tail lights while the car brakes. */
  brake: Geo;
  decals: Decal[];
  /** The number roundel of the old cars: a white disc behind the door number. */
  roundel?: boolean;
}

/** A round part on its side (axis across the car): `n` sides, center, radius, from z0 out to z1. Caps at z1 only. */
function disc(
  g: Geo,
  cx: number,
  cy: number,
  r: number,
  z0: number,
  z1: number,
  col: Paint,
  n = 10,
): void {
  const c = tint(col);
  const pt = (k: number, z: number): V3 => {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  };
  const out = Math.sign(z1 || 1);
  const mid: V3 = [cx, cy, (z0 + z1) / 2];
  if (z0 !== z1)
    for (let k = 0; k < n; k++)
      face(g, [pt(k, z0), pt(k + 1, z0), pt(k + 1, z1), pt(k, z1)], mid, c);
  // The cap, as a fan of quads, wound to face out along z.
  const cap: V3 = [cx, cy, z1 - out];
  for (let k = 1; k < n - 1; k += 2)
    face(g, [pt(0, z1), pt(k, z1), pt(k + 1, z1), pt(k + 2, z1)], cap, c);
}

/**
 * Four wheels: a dark wheel well on the body side, a round tire with two
 * sidewall marks, the rim and a hub. `x` is the axle, `w` the body side, `d`
 * the tire's diameter, `tw` its width.
 */
function wheels(
  g: Geo,
  x: number,
  w: number,
  d: number,
  tw: number,
  rim: string,
  hub = 0.5,
  lug: string = K.lug,
): void {
  const r = d / 2;
  for (const sx of [x, -x])
    for (const sz of [1, -1]) {
      disc(g, sx, r, r * 1.16, sz * (w + 0.004), sz * (w + 0.004), K.well, 8);
      disc(g, sx, r, r, sz * (w - tw), sz * (w + 0.014), K.tire, 12);
      for (const a of [0.35, 0.35 + Math.PI]) {
        const mx = sx + Math.cos(a) * r * 0.78;
        const my = r + Math.sin(a) * r * 0.78;
        box(g, mx, my, sz * (w + 0.016), 0.1, 0.05, 0.006, K.sidewall);
      }
      disc(g, sx, r, r * hub, sz * (w + 0.014), sz * (w + 0.024), rim, 10);
      disc(g, sx, r, r * hub * 0.32, sz * (w + 0.024), sz * (w + 0.032), lug, 6);
    }
}

/** Regional tour: the classic stock car. */
function stock(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  const brake = newGeo();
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
  for (const z of [0.78, 0.55, -0.55, -0.78]) box(g, 2.425, 0.6, z, 0.03, 0.18, 0.18, LAMP);
  for (const z of [0.8, -0.8]) lamp(g, brake, -2.43, 0.62, z, 0.03, 0.2, 0.28);
  wheels(g, 1.55, 0.97, 0.8, 0.3, K.chrome);
  return {
    g,
    hull,
    brake,
    roundel: true,
    decals: [
      ...sides('door', -0.15, 0.56, 0.6, 0.6, 0.97),
      roof(-0.37, 1.49, 0.88),
      ...glass(
        { x: -1.3, xt: -0.95, y0: 0.86, y1: 1.46, w0: 0.86, w1: 0.72 },
        { x: 0.75, xt: 0.2, y0: 0.84, y1: 1.46, w0: 0.86, w1: 0.72 },
        0.17,
      ),
      rear('tail', -2.43, 0.62, 1.0, 0.34),
      rear('name', -2.44, 0.97, 1.6, 0.2),
      lying('logo', [2.2, 0.865], [1.2, 0.865], 0.5),
      band({ x: 0.75, xt: 0.2, y0: 0.84, y1: 1.46, w0: 0.86, w1: 0.72 }, 0.8, 0.96),
      band(
        { x: -1.32, xt: -0.97, y0: 0.86, y1: 1.47, w0: 0.87, w1: 0.73 },
        0.06,
        0.74,
        'window',
        0.13,
      ),
      band({ x: -1.32, xt: -0.97, y0: 0.86, y1: 1.47, w0: 0.87, w1: 0.73 }, 0.77, 0.93),
      ...sides('sticker', 0.67, 0.36, 0.64, 0.2, 0.97),
    ],
  };
}

/** Truck Series: a boxy pickup. */
function truck(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  const brake = newGeo();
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
  for (const z of [0.82, -0.82]) box(g, 2.43, 0.7, z, 0.03, 0.22, 0.26, LAMP);
  inked(
    g,
    hull,
    { x: 2.4, y0: 0.18, y1: 0.36, w0: 0.97 },
    { x: 2.56, y0: 0.18, y1: 0.36, w0: 0.97 },
    K.ink,
  );
  // Tall corner lights on the gate.
  for (const z of [0.86, -0.86]) lamp(g, brake, -2.415, 0.72, z, 0.03, 0.42, 0.16);
  wheels(g, 1.6, 0.98, 0.9, 0.32, K.rim);
  return {
    g,
    hull,
    brake,
    decals: [
      ...sides('door', 0.15, 0.6, 0.7, 0.7, 0.98),
      roof(0.0, 1.75, 0.95),
      // The cab's back window, over the bed.
      band({ x: -0.64, y0: 0.96, y1: 1.73, w0: 0.91, w1: 0.83 }, 0.14, 0.86, 'window', 0.14),
      ...glass(
        { x: -0.62, y0: 0.96, y1: 1.72, w0: 0.9, w1: 0.82 },
        { x: 1.0, xt: 0.62, y0: 0.94, y1: 1.72, w0: 0.9, w1: 0.82 },
        0.16,
        0.92,
        false,
      ),
      rear('tail', -2.4, 0.5, 1.0, 0.3),
      rear('name', -2.4, 0.8, 1.5, 0.17),
      lying('logo', [2.3, 0.985], [1.25, 0.985], 0.52),
      band({ x: 1.0, xt: 0.62, y0: 0.94, y1: 1.72, w0: 0.9, w1: 0.82 }, 0.8, 0.95),
      ...sides('sticker', 0.82, 0.4, 0.5, 0.16, 0.98),
    ],
  };
}

/** National: a traditional stock car, made modern. */
function national(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  const brake = newGeo();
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
    shifted(
      g,
      { x: x0, y0: nationalHood(x0) - 0.02, y1: nationalHood(x0) + 0.006, w0: w / 2 },
      { x: 2.2, y0: 0.6, y1: 0.626, w0: w / 2 },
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
  for (const z of [0.68, -0.68]) box(g, 2.37, 0.6, z, 0.12, 0.06, 0.4, LAMP);
  for (const z of [0.68, -0.68]) lamp(g, brake, -2.45, 0.68, z, 0.03, 0.08, 0.5);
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
  // Side exhaust, right side, ahead of the rear wheel.
  box(g, -0.95, 0.24, 1.0, 0.26, 0.1, 0.06, K.chrome);
  return {
    g,
    hull,
    brake,
    decals: [
      ...sides('door', -0.2, 0.48, 0.62, 0.62, 0.98),
      roof(-0.4, 1.33, 0.82),
      ...glass(
        { x: -2.0, xt: -0.9, y0: 0.76, y1: 1.3, w0: 0.88, w1: 0.68 },
        { x: 0.95, xt: 0.1, y0: 0.7, y1: 1.3, w0: 0.88, w1: 0.68 },
      ),
      rear('tail', -2.445, 0.44, 1.0, 0.36),
      rear('name', -2.46, 0.94, 1.6, 0.22),
      lying('logo', [2.08, nationalHood(2.08) + 0.01], [1.22, nationalHood(1.22) + 0.01], 0.44),
      band({ x: 0.95, xt: 0.1, y0: 0.7, y1: 1.3, w0: 0.88, w1: 0.68 }, 0.8, 0.96),
      band({ x: -2.0, xt: -0.9, y0: 0.76, y1: 1.3, w0: 0.88, w1: 0.68 }, 0.8, 0.95),
      ...sides('sticker', 0.62, 0.52, 0.5, 0.16, 0.98),
    ],
  };
}

/** Premier: low, wide and sleek. */
function premier(a: string, b: string, style: number): Built {
  const g = newGeo();
  const hull = newGeo();
  const brake = newGeo();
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
  // Hood: a center stripe or a nose in the second color, and a vent on each fender.
  const h = (x: number, d: number): number => premierHood(x) + d;
  if (style === 1)
    block(
      g,
      { x: 1.05, y0: h(1.05, -0.02), y1: h(1.05, 0.006), w0: 0.3 },
      { x: 2.1, y0: h(2.1, -0.02), y1: h(2.1, 0.006), w0: 0.3 },
      b,
    );
  else if (style === 2)
    block(
      g,
      { x: 1.75, y0: h(1.75, -0.02), y1: h(1.75, 0.006), w0: 0.88 },
      { x: 2.1, y0: h(2.1, -0.02), y1: h(2.1, 0.006), w0: 0.88 },
      b,
    );
  else
    for (const z of [0.36, -0.36])
      shifted(
        g,
        { x: 1.1, y0: h(1.1, -0.02), y1: h(1.1, 0.006), w0: 0.08 },
        { x: 2.05, y0: h(2.05, -0.02), y1: h(2.05, 0.006), w0: 0.08 },
        b,
        z,
      );
  for (const z of [0.8, -0.8]) box(g, 1.3, 0.69, z, 0.42, 0.03, 0.18, K.ink);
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
  lamp(g, brake, -2.485, 0.56, 0, 0.03, 0.07, 1.6);
  for (const z of [0.62, -0.62]) box(g, 2.3, 0.5, z, 0.14, 0.04, 0.42, LAMP);
  wheels(g, 1.58, 1.0, 0.7, 0.34, K.rim, 0.62);
  // Side exhausts ahead of the rear wheels.
  for (const z of [1, -1]) box(g, -0.92, 0.2, z * 0.95, 0.3, 0.1, 0.06, K.chrome);
  return {
    g,
    hull,
    brake,
    decals: [
      ...sides('door', -0.2, 0.42, 0.52, 0.52, 0.92),
      roof(-0.4, 1.11, 0.64),
      ...glass(
        { x: -2.25, xt: -0.75, y0: 0.66, y1: 1.08, w0: 0.84, w1: 0.56 },
        { x: 1.05, xt: -0.05, y0: 0.6, y1: 1.08, w0: 0.84, w1: 0.56 },
      ),
      rear('tail', -2.485, 0.36, 0.8, 0.28),
      rear('name', -2.52, 0.82, 1.6, 0.2),
      lying('logo', [2.02, premierHood(2.02) + 0.01], [1.2, premierHood(1.2) + 0.01], 0.42),
      band({ x: 1.05, xt: -0.05, y0: 0.6, y1: 1.08, w0: 0.84, w1: 0.56 }, 0.78, 0.95),
      band({ x: -2.25, xt: -0.75, y0: 0.66, y1: 1.08, w0: 0.84, w1: 0.56 }, 0.78, 0.94),
      ...sides('sticker', 0.52, 0.32, 0.56, 0.15, 0.92),
    ],
  };
}

const BUILD: Record<CarBody, (a: string, b: string, style: number) => Built> = {
  stock,
  truck,
  national,
  premier,
};

/**
 * A body's mesh. Paint is shaded a little darker toward the ground (the sills
 * and bumpers sit in the car's own shadow), which rounds out the flat panels.
 */
function geoMesh(g: Geo, mat: T.Material, shade = false): T.Mesh {
  const b = new T.BufferGeometry();
  b.setAttribute('position', new T.Float32BufferAttribute(g.p, 3));
  const c = shade
    ? g.c.map((v, k) => {
        const y = g.p[k - (k % 3) + 1] ?? 1;
        return v * (0.68 + 0.32 * Math.min(1, Math.max(0, (y - 0.1) / 0.75)));
      })
    : g.c;
  b.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  b.setIndex(g.i);
  b.computeVertexNormals();
  return new T.Mesh(b, mat);
}

/** Glossy paint: a sun glint slides over the panels as the car turns. */
export const bodyMat = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 46,
  specular: new T.Color(0x3a3a3a),
});
/** Brake lights: unlit, so they glow at night and in shadow too. */
export const brakeMat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const hullMat = new T.MeshBasicMaterial({ color: K.ink, side: T.BackSide });

/** A soft shadow under the car: dark in the middle, fading out past the body. */
function shadowTexture(): T.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const x = c.getContext('2d');
  if (!x) return null;
  x.scale(1, 0.5);
  const r = x.createRadialGradient(32, 32, 6, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,1)');
  r.addColorStop(0.55, 'rgba(0,0,0,0.75)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = r;
  x.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export const shadowMat = new T.MeshBasicMaterial({
  color: K.ink,
  map: shadowTexture(),
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

/** The decal texture's layout, in pixels: x, y, width, height. */
const ATLAS = { w: 512, h: 320 };
const SLOTS: Record<Slot, [number, number, number, number]> = {
  door: [0, 0, 128, 128],
  tail: [128, 0, 128, 128],
  logo: [256, 0, 128, 128],
  sticker: [384, 0, 128, 40],
  glint: [384, 40, 128, 88],
  name: [0, 128, 512, 64],
  banner: [0, 192, 512, 64],
  window: [0, 256, 128, 64],
};

/** Contingency stickers: the small decals every car carries on its front fenders. */
const STICKERS = [
  '#f6f5ef',
  '#ffd23f',
  '#cf2a22',
  '#2659d9',
  '#f6f5ef',
  '#141414',
  '#f26a1b',
  '#5fd47a',
];

/** Text squeezed to fit a width, with an ink outline when `ink` is set. */
function fitText(
  x: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  size: number,
  maxW: number,
  fill: string,
  ink = 0,
): void {
  x.font = `${size}px ${font.display}`;
  const w = x.measureText(text).width;
  x.save();
  x.translate(cx, cy);
  if (w > maxW) x.scale(maxW / w, 1);
  if (ink) {
    x.lineJoin = 'round';
    x.lineWidth = ink;
    x.strokeStyle = K.ink;
    x.strokeText(text, 0, 0);
  }
  x.fillStyle = fill;
  x.fillText(text, 0, 0);
  x.restore();
}

/** The car's decals in one texture: numbers, the hood logo, the sponsor's name, the banner, stickers. */
function decalTexture(look: CarLook, roundel: boolean, tailAspect: number): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = ATLAS.w;
  c.height = ATLAS.h;
  const x = c.getContext('2d');
  if (x) {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const big = look.num.length > 2 ? 78 : 104;
    // Door and roof number.
    if (roundel) {
      x.fillStyle = K.roundel;
      x.strokeStyle = K.ink;
      x.lineWidth = 6;
      x.beginPath();
      x.arc(64, 64, 58, 0, Math.PI * 2);
      x.fill();
      x.stroke();
      fitText(x, look.num, 64, 70, big, 110, K.ink);
    } else fitText(x, look.num, 64, 70, big + 8, 120, look.secondary, 10);
    // Tail number: a strip 128 wide and 128 / aspect tall, centered.
    const th = 128 / tailAspect;
    fitText(
      x,
      look.num,
      192,
      64 + th * 0.06,
      Math.round(th * 1.6),
      124,
      look.secondary,
      Math.max(3, th * 0.12),
    );
    // Hood logo.
    if (look.logo) {
      // A disc in the body color with an ink rim, so the logo reads over a hood stripe too.
      x.fillStyle = look.primary;
      x.strokeStyle = K.ink;
      x.lineWidth = 7;
      x.beginPath();
      x.arc(320, 64, 58, 0, Math.PI * 2);
      x.fill();
      x.stroke();
      const s = 3.5;
      x.save();
      x.translate(320 - 12 * s, 64 - 12 * s);
      x.scale(s, s);
      const path = new Path2D(ICONS[look.logo]);
      x.lineJoin = 'round';
      x.lineWidth = 2.2;
      x.strokeStyle = K.ink;
      x.stroke(path);
      x.fillStyle = look.secondary;
      x.fill(path, 'evenodd');
      x.restore();
    }
    const name = (look.name ?? '').toUpperCase();
    if (name) {
      // The sponsor's name, for the spoiler and the tailgate.
      fitText(x, name, 256, 160 + 3, 64, 496, look.secondary, 9);
      // The windshield banner: light letters on a dark band.
      x.fillStyle = K.ink;
      x.fillRect(0, 192, 512, 64);
      fitText(x, name, 256, 224 + 3, 54, 470, K.roundel);
    }
    // The sky's glint on glass: two slanted streaks.
    x.fillStyle = K.glint;
    for (const [a, w] of [
      [404, 22],
      [436, 9],
    ] as const) {
      x.beginPath();
      x.moveTo(a, 128);
      x.lineTo(a + w, 128);
      x.lineTo(a + w + 40, 40);
      x.lineTo(a + 40, 40);
      x.fill();
    }
    // A back window set into a painted panel: glass with the sky's streaks.
    x.fillStyle = K.glass;
    x.fillRect(0, 256, 128, 64);
    x.fillStyle = K.glint;
    for (const [a, w] of [
      [18, 20],
      [48, 8],
    ] as const) {
      x.beginPath();
      x.moveTo(a, 320);
      x.lineTo(a + w, 320);
      x.lineTo(a + w + 34, 256);
      x.lineTo(a + 34, 256);
      x.fill();
    }
    // Contingency stickers: two rows of small decals, a different mix per car.
    let seed = 0;
    for (const ch of look.num) seed = seed * 31 + ch.charCodeAt(0);
    for (let row = 0; row < 2; row++)
      for (let k = 0; k < 4; k++) {
        const col = STICKERS[(seed + row * 3 + k * 5) % STICKERS.length] ?? K.roundel;
        const sx = 386 + k * 31;
        const sy = 2 + row * 19;
        x.fillStyle = K.ink;
        x.fillRect(sx, sy, 29, 17);
        x.fillStyle = col;
        x.fillRect(sx + 2, sy + 2, 25, 13);
        x.fillStyle = col === K.ink ? K.roundel : K.ink;
        x.fillRect(sx + 6, sy + 7, 17, 3);
      }
  }
  const t = new T.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v: V3): number => Math.hypot(v[0], v[1], v[2]);

/** The name of a car's brake light mesh: the view shows it while that car brakes. */
export const BRAKE_LIGHTS = 'brake';

/** One car in the series' body, painted in the sponsor's colors, with its numbers and decals. */
export function carObject(look: CarLook, body: CarBody, style: number): T.Group {
  const grp = new T.Group();
  const {
    g,
    hull,
    brake,
    decals,
    roundel = false,
  } = BUILD[body](look.primary, look.secondary, style);
  grp.add(geoMesh(g, bodyMat, true));
  grp.add(geoMesh(hull, hullMat));
  const lights = geoMesh(brake, brakeMat);
  lights.name = BRAKE_LIGHTS;
  lights.visible = false;
  grp.add(lights);
  const tailQ = decals.find((d) => d.slot === 'tail')?.q;
  const tailAspect = tailQ ? len(sub(tailQ[1], tailQ[0])) / len(sub(tailQ[3], tailQ[0])) : 3;
  const at: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const d of decals) {
    if ((d.slot === 'name' || d.slot === 'banner') && !look.name) continue;
    if (d.slot === 'logo' && !look.logo) continue;
    const [sx, sy, sw, sh] = SLOTS[d.slot];
    const u0 = sx / ATLAS.w;
    const u1 = (sx + sw) / ATLAS.w;
    let v0 = 1 - (sy + sh) / ATLAS.h;
    let v1 = 1 - sy / ATLAS.h;
    if (d.slot === 'tail') {
      // The tail strip: as tall as its aspect, centered in its square.
      const mid = (v0 + v1) / 2;
      const half = (v1 - v0) / tailAspect / 2;
      v0 = mid - half;
      v1 = mid + half;
    }
    const n = at.length / 3;
    for (const p of d.q) at.push(p[0], p[1], p[2]);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const ng = new T.BufferGeometry();
  ng.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  ng.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  ng.setIndex(idx);
  ng.computeVertexNormals();
  grp.add(
    new T.Mesh(
      ng,
      new T.MeshPhongMaterial({
        alphaTest: 0.5,
        shininess: 46,
        specular: new T.Color(0x3a3a3a),
        map: decalTexture(look, roundel, tailAspect),
      }),
    ),
  );
  const sh = new T.Mesh(new T.PlaneGeometry(6.4, 3.2), shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  grp.add(sh);
  grp.matrixAutoUpdate = false;
  return grp;
}
