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
