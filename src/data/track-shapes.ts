/**
 * Track outlines: rounded polygons (see src/sim/shape.ts), traced
 * counterclockwise from the bottom-left corner so the frontstretch runs left
 * to right along the bottom and turn 1 is on the right. Sizes here only set
 * proportions: each track scales its shape to its own lap.
 */
import type { Corner } from '../sim/shape';

/** A rectangle W wide and H tall with a radius at each corner, plus points pushed out of the front or back. */
function rect(
  W: number,
  H: number,
  rs: readonly [number, number, number, number],
  front: readonly Corner[] = [],
  back: readonly Corner[] = [],
): Corner[] {
  const [r0, r1, r2, r3] = rs;
  return [
    { x: -W / 2, y: -H / 2, r: r0 },
    ...front,
    { x: W / 2, y: -H / 2, r: r1 },
    { x: W / 2, y: H / 2, r: r2 },
    ...back,
    { x: -W / 2, y: H / 2, r: r3 },
  ];
}

/** Stadium oval: straights L long, half-circle ends of radius r. */
export const oval = (L: number, r: number): Corner[] => rect(L + 2 * r, 2 * r, [r, r, r, r]);

/** Tri-oval: the frontstretch bows out k at a dogleg of radius rm. */
export const triOval = (L: number, r: number, k: number, rm: number): Corner[] =>
  rect(L + 2 * r, 2 * r, [r, r, r, r], [{ x: 0, y: -r - k, r: rm }]);

/** Quad-oval: two doglegs w either side of the start line. */
export const quadOval = (L: number, r: number, k: number, w: number, rm: number): Corner[] =>
  rect(
    L + 2 * r,
    2 * r,
    [r, r, r, r],
    [
      { x: -w, y: -r - k, r: rm },
      { x: w, y: -r - k, r: rm },
    ],
  );

/** D-oval: the whole frontstretch is one long, gentle arc bowing out k. */
export function dOval(L: number, r: number, k: number): Corner[] {
  const W = L + 2 * r;
  const e = Math.hypot(W / 2, k);
  const half = Math.atan2(k, W / 2);
  const tEnd = r * Math.tan((Math.PI / 2 + half) / 2);
  const rm = ((e - tEnd) / Math.tan(half)) * 0.97;
  return rect(W, 2 * r, [r, r, r, r], [{ x: 0, y: -r - k, r: rm }]);
}

/** Egg: turns 1 and 2 (right end) of radius about r12, turns 3 and 4 (left end) about r34. */
export function egg(
  L: number,
  r12: number,
  r34: number,
  f = 0.9,
  back: readonly Corner[] = [],
): Corner[] {
  return [
    { x: -L / 2 - r34, y: -r34, r: r34 * f },
    { x: L / 2 + r12, y: -r12, r: r12 * f },
    { x: L / 2 + r12, y: r12, r: r12 * f },
    ...back,
    { x: -L / 2 - r34, y: r34, r: r34 * f },
  ];
}

/** Triangle: a long frontstretch, turn 1, a long backstretch, the tunnel turn, a short chute and a wide turn 3. */
export function triangle(): Corner[] {
  const a = 3740;
  const b = 3055;
  const c = 1780;
  const x2 = (a * a + c * c - b * b) / (2 * a);
  const y2 = Math.sqrt(c * c - x2 * x2);
  return [
    { x: 0, y: 0, r: 560 },
    { x: a, y: 0, r: 470 },
    { x: x2, y: y2, r: 250 },
  ];
}

/** Rectangle: four flat 90° turns joined by two long straights and two short chutes. */
export const rectangle = (): Corner[] => rect(943, 443, [159, 159, 159, 159]);

/**
 * A road course in the spirit of Watkins Glen's 2.45-mile layout, traced
 * clockwise from the real track's map (north is up, in meters, from
 * OpenStreetMap): the frontstretch climbs north to the Ninety, the esses
 * sweep down the east side onto the long back straight, the bus stop, the
 * long Outer Loop at the south end, the diagonal back up, the fast lefthander
 * and turn 11 onto the frontstretch.
 */
export const glen = (): Corner[] => [
  { x: -342, y: 47, r: 50 },
  { x: -292, y: 824, r: 48 },
  { x: 91, y: 754, r: 100 },
  { x: 140, y: 489, r: 100 },
  { x: 355, y: 300, r: 210 },
  { x: 377, y: -385, r: 46 },
  { x: 338, y: -430, r: 46 },
  { x: 345, y: -495, r: 46 },
  { x: 384, y: -550, r: 46 },
  { x: 389, y: -752, r: 95 },
  { x: 174, y: -758, r: 90 },
  { x: -4, y: 32, r: 60 },
];

/**
 * A road course in the spirit of the Circuit of the Americas, traced
 * counterclockwise from the last turn (north is up, in meters from the turn
 * centers on the real map): the frontstretch climbs to a left hairpin (turn 1),
 * then the esses snake up the hill to turn 11's hairpin, the long back
 * straight, the tight stadium section, the long right-hand carousel and two
 * lefts onto the frontstretch.
 */
export const americas = (): Corner[] => [
  { x: -760, y: -10, r: 70 },
  { x: -80, y: -540, r: 52 },
  { x: -100, y: -290, r: 110 },
  { x: -20, y: -140, r: 90 },
  { x: 110, y: -90, r: 80 },
  { x: 160, y: 50, r: 80 },
  { x: 320, y: 95, r: 80 },
  { x: 450, y: 190, r: 70 },
  { x: 580, y: 225, r: 60 },
  { x: 670, y: 165, r: 60 },
  { x: 860, y: 215, r: 120 },
  { x: 1110, y: 530, r: 52 },
  { x: -50, y: 305, r: 55 },
  { x: 35, y: 110, r: 55 },
  { x: -90, y: 110, r: 55 },
  { x: -140, y: 245, r: 45 },
  { x: -235, y: 200, r: 45 },
  { x: -110, y: -20, r: 75 },
  { x: -250, y: -110, r: 75 },
  { x: -490, y: 95, r: 65 },
];

/**
 * One leg of a track: a straight of `s`, then a turn of `a` degrees (left is
 * positive, as on an oval) of radius `r`. Real tracks are measured this way
 * (straightaway lengths, turn radii), so feet go straight in.
 */
export interface Leg {
  s: number;
  a: number;
  r: number;
}

/**
 * A track from its legs, starting down the frontstretch. The turns must add up
 * to a full circle; small gaps in the published lengths are closed by
 * stretching or shortening the straights as little as possible (least
 * squares), so the turns keep their angles and radii.
 */
export function legs(given: readonly Leg[]): Corner[] {
  // A corner of a rounded polygon can't turn 180° or more: split each big turn in two.
  const list = given.flatMap((l) =>
    Math.abs(l.a) >= 120
      ? [
          { s: l.s, a: l.a / 2, r: l.r },
          { s: 0, a: l.a / 2, r: l.r },
        ]
      : [l],
  );
  const n = list.length;
  const rad = list.map((l) => (l.a * Math.PI) / 180);
  const total = rad.reduce((a, b) => a + b, 0);
  if (Math.abs(Math.abs(total) - 2 * Math.PI) > 1e-6)
    throw new Error(`legs: turns add to ${total}`);
  // The heading down each straight.
  const head: number[] = [];
  let h = 0;
  for (let i = 0; i < n; i++) {
    head.push(h);
    h += rad[i] ?? 0;
  }
  const walk = (s: readonly number[]) => {
    let x = 0;
    let y = 0;
    const at: { x: number; y: number }[] = [];
    for (let i = 0; i < n; i++) {
      const l = list[i];
      const hi = head[i] ?? 0;
      if (!l) continue;
      const tIn = l.r * Math.tan(Math.abs(rad[i] ?? 0) / 2);
      const prev = list[(i + n - 1) % n];
      const tPrev = prev ? prev.r * Math.tan(Math.abs(rad[(i + n - 1) % n] ?? 0) / 2) : 0;
      // From the previous corner point down this straight to this corner point.
      const run = tPrev + (s[i] ?? 0) + tIn;
      x += Math.cos(hi) * run;
      y += Math.sin(hi) * run;
      at.push({ x, y });
    }
    return at;
  };
  const s0 = list.map((l) => l.s);
  const end = walk(s0)[n - 1] ?? { x: 0, y: 0 };
  // The last corner point should land back where the walk began: spread the miss over the straights.
  const ex = end.x;
  const ey = end.y;
  let a = 0;
  let b = 0;
  let c = 0;
  // Only real straights stretch: the joins inside a split turn stay at zero.
  const free = list.map((l) => (l.s > 0 ? 1 : 0));
  for (let i = 0; i < n; i++) {
    if (!free[i]) continue;
    const hi = head[i] ?? 0;
    a += Math.cos(hi) ** 2;
    b += Math.cos(hi) * Math.sin(hi);
    c += Math.sin(hi) ** 2;
  }
  const det = a * c - b * b;
  const miss = Math.hypot(ex, ey);
  let lx = 0;
  let ly = 0;
  if (miss > 1e-3) {
    if (det < 1e-3) throw new Error('legs: the straights cannot close the gap');
    lx = (c * -ex - b * -ey) / det;
    ly = (a * -ey - b * -ex) / det;
  }
  const s = s0.map(
    (v, i) => v + (free[i] ?? 0) * (Math.cos(head[i] ?? 0) * lx + Math.sin(head[i] ?? 0) * ly),
  );
  if (s.some((v) => v < 0)) throw new Error('legs: a straight came out negative');
  const pts = walk(s);
  // Turn it so the frontstretch (the legs before the first real turn) runs left to right, on average.
  const k = Math.max(
    0,
    list.findIndex((l) => Math.abs(l.a) >= 60),
  );
  const spin = -((head[0] ?? 0) + (head[k] ?? 0)) / 2;
  const cs = Math.cos(spin);
  const sn = Math.sin(spin);
  const turned = pts.map((p) => ({ x: p.x * cs - p.y * sn, y: p.x * sn + p.y * cs }));
  // pieces() starts with the straight after corner 0: put the last corner first so the frontstretch leads.
  const last = turned[n - 1];
  const out = [last, ...turned.slice(0, n - 1)];
  const rs = [list[n - 1], ...list.slice(0, n - 1)];
  return out.map((p, i) => ({ x: p?.x ?? 0, y: p?.y ?? 0, r: rs[i]?.r ?? 0 }));
}

/**
 * A three-turn track from its three straights and turn radii (Pocono): the
 * turn angles are worked out so the straights, laid along a triangle's sides,
 * come out at the published lengths.
 */
export function threeTurns(
  straights: readonly [number, number, number],
  radii: readonly [number, number, number],
): Corner[] {
  // Turn i follows straight i. Guess the angles from the straights alone, then refine.
  let ang = [120, 120, 120];
  for (let it = 0; it < 60; it++) {
    const tan = (i: number) => (radii[i] ?? 0) * Math.tan(((ang[i] ?? 0) * Math.PI) / 360);
    // Side i of the triangle: straight i plus the turn either end of it.
    const side = straights.map((v, i) => v + tan(i) + tan((i + 2) % 3));
    const [A, B, C] = side as [number, number, number];
    // The interior angle at the corner after side i is opposite side i+1.
    const inner = [
      Math.acos((A * A + C * C - B * B) / (2 * A * C)),
      Math.acos((A * A + B * B - C * C) / (2 * A * B)),
      Math.acos((B * B + C * C - A * A) / (2 * B * C)),
    ];
    // After side 0 (A) comes the corner between A and B: interior angle opposite C.
    const next = [
      180 - (inner[1] ?? 0) * (180 / Math.PI),
      180 - (inner[2] ?? 0) * (180 / Math.PI),
      0,
    ];
    next[2] = 360 - (next[0] ?? 0) - (next[1] ?? 0);
    ang = next;
  }
  return legs(straights.map((s, i) => ({ s, a: ang[i] ?? 0, r: radii[i] ?? 0 })));
}

/**
 * An egg from its straights and end radii: turns 1 and 2 of radius r12, turns
 * 3 and 4 of r34, the straights angled to meet both ends (Darlington).
 */
export function eggLegs(L: number, r12: number, r34: number): Corner[] {
  const phi = (Math.atan2(r12 - r34, L) * 180) / Math.PI;
  return legs([
    { s: L, a: 180 + 2 * phi, r: r12 },
    { s: L, a: 180 - 2 * phi, r: r34 },
  ]);
}
