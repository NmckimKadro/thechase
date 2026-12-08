/* Scratch for the track mockups: not for merging. */
import { createOval, type Track } from '../sim';
import type { Corner } from '../sim/shape';

const stadium = (L: number, r: number): Corner[] => [
  { x: -L / 2, y: -r, r },
  { x: L / 2 + r, y: -r, r },
  { x: L / 2 + r, y: r, r },
  { x: -L / 2 - r, y: r, r },
  { x: -L / 2 - r, y: -r, r },
].slice(1).concat([]).map((c) => c) as Corner[];

// Bounding-rectangle builders. Corner 0 is the bottom-left; the first straight
// (corner 0 -> 1) is the frontstretch, run left to right, then counterclockwise.
function rect(W: number, H: number, rs: [number, number, number, number], front: Corner[] = [], back: Corner[] = []): Corner[] {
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
const oval = (L: number, r: number) => rect(L + 2 * r, 2 * r, [r, r, r, r]);
const tri = (L: number, r: number, k: number, rm: number) =>
  rect(L + 2 * r, 2 * r, [r, r, r, r], [{ x: 0, y: -r - k, r: rm }]);
const quad = (L: number, r: number, k: number, w: number, rm: number) =>
  rect(L + 2 * r, 2 * r, [r, r, r, r], [
    { x: -w, y: -r - k, r: rm },
    { x: w, y: -r - k, r: rm },
  ]);
// D-oval: the whole frontstretch is one long, gentle arc (rm is ignored: the
// biggest radius that fits).
function dee(L: number, r: number, k: number, _rm = 0): Corner[] {
  const W = L + 2 * r;
  const e = Math.hypot(W / 2, k);
  const half = Math.atan2(k, W / 2);
  const tD = r * Math.tan((Math.PI / 2 + half) / 2);
  const rm = ((e - tD) / Math.tan(half)) * 0.97;
  return rect(W, 2 * r, [r, r, r, r], [{ x: 0, y: -r - k, r: rm }]);
}
// Egg: right end (turns 1-2) height 2*r1, left end (3-4) height 2*r2.
function egg(L: number, r1: number, r2: number, f = 0.97, back: Corner[] = []): Corner[] {
  return [
    { x: -L / 2 - r2, y: -r2, r: r2 * f },
    { x: L / 2 + r1, y: -r1, r: r1 * f },
    { x: L / 2 + r1, y: r1, r: r1 * f },
    ...back,
    { x: -L / 2 - r2, y: r2, r: r2 * f },
  ];
}
function triangle(): Corner[] {
  // Long frontstretch, turn 1, long backstretch, tunnel turn, short chute, turn 3.
  const a = 3740, b = 3055, c = 1780;
  const x2 = (a * a + c * c - b * b) / (2 * a);
  const y2 = Math.sqrt(c * c - x2 * x2);
  return [
    { x: 0, y: 0, r: 760 },
    { x: a, y: 0, r: 470 },
    { x: x2, y: y2, r: 300 },
  ];
}


const base = { laneWidth: 8, lanes: 3, corner: 0.92, tireWear: 1.3, aiCorner: 0.98 } as const;
export const MOCK_TRACKS: Track[] = [
  createOval({ ...base, id: 'the-handle', name: 'The Handle', kind: 'short', miles: 0.33, lapSeconds: 6, straight: 90, radius: 48, banking: 10, mph: 98, scenery: 'dusk', surface: 'dirt', shape: egg(95, 64, 44, 0.9) }),
  createOval({ ...base, id: 'blue-ridge', name: 'Blue Ridge Speedway', kind: 'short', miles: 0.53, lapSeconds: 7, straight: 150, radius: 34, banking: 12, mph: 96, scenery: 'day', shape: oval(150, 34) }),
  createOval({ ...base, id: 'state-line', name: 'State Line Motor Speedway', kind: 'short', miles: 0.5, lapSeconds: 6.9, straight: 110, radius: 55, banking: 26, mph: 124, scenery: 'night', surface: 'concrete', shape: oval(110, 55) }),
  createOval({ id: 'neon-valley', name: 'Neon Valley Speedway', kind: 'intermediate', miles: 1.5, lapSeconds: 11.4, straight: 200, radius: 95, laneWidth: 9, lanes: 3, banking: 20, mph: 174, scenery: 'night', shape: tri(190, 95, 30, 300) }),
  createOval({ id: 'tri-peaks', name: 'Tri-Peaks Raceway', kind: 'intermediate', miles: 2.5, lapSeconds: 18, straight: 330, radius: 140, laneWidth: 9, lanes: 4, banking: 14, mph: 180, scenery: 'day', shape: triangle() }),
];
