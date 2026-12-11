/**
 * The chase-view race screen: the 3D world (three.js), the HUD, the thumb
 * controls, the pause card and the loop that runs one race. The game mounts it
 * over its own screens; it decides what a race is (track, field, laps) and
 * what happens when it ends.
 */
import './chase.css';
import * as T from 'three';
import type { Difficulty } from '../sim';
import type { Track } from '../sim/track';
import type { Audio } from '../audio/audio';
import { color, font } from '../ui/tokens';
import { CHASE3D as K } from '../render/palette';
import { CHASE } from './tuning';
import {
  aiEntry,
  chaseTrack,
  createChaseRace,
  DT,
  limits,
  lineD,
  pos,
  stepChase,
  tangent,
  toTrack,
  turnInfo,
  type ChaseCar,
  type ChaseInput,
  type ChaseRace,
  type ChaseTrack,
} from './sim';
import type { ViewStats } from './run-log';

/** How a car is painted. */
export interface ChaseLook {
  primary: string;
  secondary: string;
  /** The number shown on it. */
  num: string;
}

/** One race for the screen to run. */
export interface ChaseRun {
  track: Track;
  seed: number;
  laps: number;
  playerSlot: number;
  level: Difficulty;
  /** The AI cars in grid order (your car's slot is skipped): number, stars, team car pace. */
  entries: { num: string; stars: number; car: number }[];
  playerNum: string;
  /** Your car: top speed, grip, how easily it damages. */
  car?: { speed: number; grip: number; damage: number };
  /** The series' car: lower series are slower. */
  power: number;
  cautions: boolean;
  /** The test driver takes your car (checks without hands). */
  bot?: boolean;
}

export interface ChaseHandlers {
  done(race: ChaseRace, view: ViewStats): void;
  /** Leaving early, or restarting: the race as it stood. */
  quit(race: ChaseRace | null, view: ViewStats): void;
  /** You finished a lap (the race log is sent live). */
  lap?(race: ChaseRace, view: ViewStats): void;
  /** Restart race on the pause card, when the race may be run again; `left` hears about the race given up. */
  restart?: () => ChaseRun;
  left?(race: ChaseRace | null, view: ViewStats): void;
  quitLabel: string;
}

export interface ChaseScreen {
  readonly open: boolean;
  readonly race: ChaseRace | null;
  run(run: ChaseRun, handlers: ChaseHandlers): void;
  close(): void;
}

/** Grass each side of a road course before the barrier. */
const RUNOFF = CHASE.runoff;
const smooth = (x: number) => {
  x = x < 0 ? 0 : x > 1 ? 1 : x;
  return x * x * (3 - 2 * x);
};

/** The banking at `s`, radians: it rolls in over the last stretch of the straight. */
function bankAt(t: ChaseTrack, s: number): number {
  const ti = turnInfo(t, s);
  let k: number;
  if (ti.u >= 0) {
    const din = ti.u * ti.len;
    k = 0.5 + 0.5 * smooth(Math.min(din, ti.len - din) / 30);
  } else k = 0.5 - 0.5 * smooth(Math.min(ti.dist, ti.since) / 30);
  return ((t.bank[0] + (t.bank[1] - t.bank[0]) * k) * Math.PI) / 180;
}
function heightAt(t: ChaseTrack, s: number, d: number): number {
  return Math.max(0, d + t.o + t.apron) * Math.tan(bankAt(t, s));
}
function P3(t: ChaseTrack, s: number, d: number, lift = 0): T.Vector3 {
  const p = pos(t, s, d);
  return new T.Vector3(p.x, heightAt(t, s, d) + lift, -p.y);
}

interface Pose {
  P: T.Vector3;
  N: T.Vector3;
  dir(h: number): T.Vector3;
}
/** A car's place and attitude on the banking. */
function pose(t: ChaseTrack, x: number, y: number): Pose {
  const tc = toTrack(t, x, y);
  const ta = tangent(t, tc.s);
  const b = bankAt(t, tc.s);
  const ox = Math.sin(ta);
  const oy = -Math.cos(ta);
  const T3 = new T.Vector3(Math.cos(ta), 0, -Math.sin(ta));
  const up = Math.max(0, tc.d + t.o + t.apron);
  const O3 =
    up > 0
      ? new T.Vector3(ox * Math.cos(b), Math.sin(b), -oy * Math.cos(b))
      : new T.Vector3(ox, 0, -oy);
  const N = new T.Vector3().crossVectors(O3, T3).normalize();
  return {
    P: new T.Vector3(x, up * Math.tan(b), -y),
    N,
    dir(h) {
      const rel = h - ta;
      return T3.clone()
        .multiplyScalar(Math.cos(rel))
        .addScaledVector(O3, -Math.sin(rel))
        .normalize();
    },
  };
}

function tex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  rx = 1,
  ry = 1,
): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  const x = new T.CanvasTexture(c);
  x.wrapS = x.wrapT = T.RepeatWrapping;
  x.repeat.set(rx, ry);
  x.anisotropy = 4;
  return x;
}

type Edge = number | ((s: number) => number);
interface StripOptions {
  step?: number;
  u?: number;
  pa?: (s: number) => T.Vector3;
  pb?: (s: number) => T.Vector3;
  /** Only this stretch of the lap (from, to), not all the way round. */
  range?: readonly [number, number];
}
/** A ribbon all the way round the lap between two edges. */
function strip(t: ChaseTrack, d0: Edge, d1: Edge, mat: T.Material, o: StripOptions = {}): T.Mesh {
  const [from, to] = o.range ?? [0, t.len];
  const n = Math.max(1, Math.ceil((to - from) / (o.step ?? 3)));
  const at: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = from + (i / n) * (to - from);
    const a = typeof d0 === 'function' ? d0(s) : d0;
    const b = typeof d1 === 'function' ? d1(s) : d1;
    const pa = o.pa ? o.pa(s) : P3(t, s, a);
    const pb = o.pb ? o.pb(s) : P3(t, s, b);
    at.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    uv.push((s - from) / (o.u ?? 10), 0, (s - from) / (o.u ?? 10), 1);
    if (i < n) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return new T.Mesh(g, mat);
}
const flat = (c: string) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });

function buildWorld(t: ChaseTrack): T.Group {
  const world = new T.Group();
  const o = t.o;
  const grass = tex(
    64,
    8,
    (g) => {
      g.fillStyle = K.grass;
      g.fillRect(0, 0, 64, 8);
      g.fillStyle = K.grassLight;
      g.fillRect(0, 0, 32, 8);
    },
    250,
    1,
  );
  const ground = new T.Mesh(
    new T.PlaneGeometry(4000, 4000),
    // Pushed back in depth: a flat road course lies almost on it.
    new T.MeshBasicMaterial({
      map: grass,
      polygonOffset: true,
      polygonOffsetFactor: 4,
      polygonOffsetUnits: 8,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = t.road ? -0.15 : -0.06;
  world.add(ground);
  // The road's right edge: the wall on an oval, a painted line on a road course.
  const hiEdge = t.road ? o - 0.18 : o;
  if (!t.road) {
    world.add(strip(t, -o - t.apron - 0.45, -o - t.apron, flat(K.inner)));
    world.add(strip(t, -o - t.apron, -o - 0.18, flat(K.apron)));
  } else world.add(strip(t, o - 0.18, o + 0.18, flat(K.line)));
  world.add(strip(t, -o - 0.18, -o + 0.18, flat(K.line)));
  if (!t.pack) {
    // The dark groove follows the line a good lap takes.
    const g0 = (s: number) =>
      Math.min(t.road ? o - 2.6 : 99, Math.max(-o + 2.6, lineD(t, s, 0) + (t.road ? 0 : 0.4)));
    world.add(strip(t, -o + 0.18, (s) => g0(s) - 2.3, flat(K.asphalt)));
    world.add(
      strip(
        t,
        (s) => g0(s) - 2.3,
        (s) => g0(s) + 2.3,
        flat(K.groove),
      ),
    );
    world.add(strip(t, (s) => g0(s) + 2.3, hiEdge, flat(K.asphalt)));
  } else {
    // Superspeedway: lanes, no groove.
    let a = -o + 0.18;
    for (let l = 0; l < 4; l++) {
      const b = l === 3 ? o : limits(t).loTrack + 0.6 + l * 3.3 + 1.65;
      world.add(strip(t, a, b - 0.12, flat(K.asphalt)));
      if (l < 3) world.add(strip(t, b - 0.12, b + 0.12, flat(K.seam)));
      a = b + 0.12;
    }
  }
  const wallT = tex(512, 32, (g) => {
    g.fillStyle = K.wall;
    g.fillRect(0, 0, 512, 32);
    K.wallBlocks.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(i * 128 + 4, 7, 56, 18);
    });
    g.fillStyle = K.ink;
    g.fillRect(0, 0, 512, 3);
    g.fillRect(0, 29, 512, 3);
  });
  const wallMat = new T.MeshBasicMaterial({ map: wallT, side: T.DoubleSide });
  if (t.road) {
    // Grass either side, then a low barrier.
    for (const side of [1, -1]) {
      const d = side * (o + RUNOFF);
      world.add(
        strip(t, 0, 0, wallMat, { u: 96, pa: (s) => P3(t, s, d, 0), pb: (s) => P3(t, s, d, 1) }),
      );
    }
  } else {
    world.add(
      strip(t, 0, 0, new T.MeshBasicMaterial({ map: wallT, side: T.DoubleSide }), {
        u: 96,
        pa: (s) => P3(t, s, o, 0),
        pb: (s) => P3(t, s, o, 1.25),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(K.wallTop), {
        pa: (s) => P3(t, s, o, 1.25),
        pb: (s) => P3(t, s, o + 0.5, 1.25),
      }),
    );
    const fenceT = tex(64, 64, (g) => {
      g.clearRect(0, 0, 64, 64);
      g.fillStyle = K.fence;
      g.fillRect(0, 0, 5, 64);
      g.fillRect(0, 0, 64, 3);
      g.strokeStyle = K.fenceWire;
      g.lineWidth = 1;
      for (let k = 8; k < 64; k += 8) {
        g.beginPath();
        g.moveTo(0, k);
        g.lineTo(64, k);
        g.moveTo(k, 0);
        g.lineTo(k, 64);
        g.stroke();
      }
    });
    world.add(
      strip(
        t,
        0,
        0,
        new T.MeshBasicMaterial({
          map: fenceT,
          transparent: true,
          side: T.DoubleSide,
          depthWrite: false,
        }),
        { u: 7, pa: (s) => P3(t, s, o + 0.3, 1.25), pb: (s) => P3(t, s, o + 0.3, 5) },
      ),
    );
    // The bank falls away to the ground outside the wall.
    world.add(
      strip(t, 0, 0, flat(K.berm), {
        step: 8,
        pa: (s) => P3(t, s, o + 0.5, 0),
        pb: (s) => {
          const p = pos(t, s, o + 36);
          return new T.Vector3(p.x, 0, -p.y);
        },
      }),
    );
  }
  // Start line
  const chk = tex(
    32,
    32,
    (g) => {
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++) {
          g.fillStyle = (a + b) % 2 ? K.line : K.ink;
          g.fillRect(a * 16, b * 16, 16, 16);
        }
    },
    t.W / 2,
    1,
  );
  const at: number[] = [];
  for (const [d, s] of [
    [-o, t.sf - 1],
    [o, t.sf - 1],
    [-o, t.sf + 1],
    [o, t.sf + 1],
  ] as const) {
    const p = P3(t, s, d, 0.03);
    at.push(p.x, p.y, p.z);
  }
  const lg = new T.BufferGeometry();
  lg.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  lg.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  lg.setIndex([0, 1, 2, 1, 3, 2]);
  world.add(
    new T.Mesh(
      lg,
      new T.MeshBasicMaterial({
        map: chk,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    ),
  );
  // Stands along both straights. A fixed sequence, so the crowd is the same every race.
  let seed = 9;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const crowd = tex(256, 64, (g) => {
    g.fillStyle = K.stand;
    g.fillRect(0, 0, 256, 64);
    for (let y = 4; y < 60; y += 6)
      for (let x = 2; x < 256; x += 5)
        if (r() < 0.82) {
          g.fillStyle = K.crowd[Math.floor(r() * K.crowd.length)] ?? K.stand;
          g.fillRect(x, y, 3, 4);
        }
  });
  // Stands along the stretches between turns, following the track round a dogleg.
  const crowdMat = new T.MeshBasicMaterial({ map: crowd, side: T.DoubleSide });
  const flatAt = (s: number, d: number, y: number) => {
    const p = pos(t, s, d);
    return new T.Vector3(p.x, y, -p.y);
  };
  t.turns.forEach((u, k) => {
    const next = t.turns[(k + 1) % t.turns.length];
    if (!next) return;
    const from = u.s1 + 14;
    let to = next.s0 - 14;
    if (to < from) to += t.len;
    if (to - from < 60 || to - from > t.len) return;
    const top = heightAt(t, (from + to) / 2, o) + 2;
    const st = (off: number) => t.out * (o + (t.road ? RUNOFF : 0) + off);
    const range = [from, to] as const;
    world.add(
      strip(t, 0, 0, crowdMat, {
        u: 40,
        range,
        pa: (s) => flatAt(s, st(13), top),
        pb: (s) => flatAt(s, st(25), top + 14),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(K.stand), {
        range,
        pa: (s) => flatAt(s, st(13), 0),
        pb: (s) => flatAt(s, st(13), top),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(K.pit), {
        range,
        pa: (s) => flatAt(s, st(25), top + 14),
        pb: (s) => flatAt(s, st(25.5), 0),
      }),
    );
  });
  // Infield along the frontstretch: pit road, its wall, haulers, the scoring pylon.
  const first = t.turns[0];
  const last = t.turns[t.turns.length - 1];
  const inn = (off: number) => -t.out * (o + t.apron + (t.road ? RUNOFF + 1 : 0) + off);
  const room = t.road ? 99 : t.R - o - t.apron;
  if (first && last && room > 16) {
    const range = [last.s1 - t.len + 18, first.s0 - 18] as const;
    world.add(
      strip(t, 0, 0, flat(K.pit), {
        range,
        pa: (s) => flatAt(s, inn(3), 0.02),
        pb: (s) => flatAt(s, inn(10), 0.02),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(K.wall), {
        range,
        pa: (s) => flatAt(s, inn(10.4), 0),
        pb: (s) => flatAt(s, inn(10.4), 0.9),
      }),
    );
    if (room > 34) {
      for (let s = range[0] + 12, k = 0; s < range[1] - 12; s += 18, k++) {
        const m = new T.Mesh(
          new T.BoxGeometry(11, 3.6, 3),
          new T.MeshLambertMaterial({ color: K.haulers[k % K.haulers.length] ?? K.wall }),
        );
        const p = pos(t, s, inn(17));
        m.position.set(p.x, 1.8, -p.y);
        m.rotation.y = tangent(t, s);
        world.add(m);
      }
      const at = pos(t, t.sf, inn(26));
      const py = new T.Mesh(
        new T.BoxGeometry(1.8, 16, 1.8),
        new T.MeshLambertMaterial({ color: K.pylon }),
      );
      py.position.set(at.x, 8, -at.y);
      world.add(py);
      const pt = new T.Mesh(
        new T.BoxGeometry(2.2, 1.6, 2.2),
        new T.MeshBasicMaterial({ color: K.inner }),
      );
      pt.position.set(at.x, 16.4, -at.y);
      world.add(pt);
    }
  }
  // Trees outside, clouds far off.
  const trees = new T.InstancedMesh(
    new T.ConeGeometry(3.2, 10, 6),
    new T.MeshLambertMaterial({ color: K.tree }),
    170,
  );
  const m4 = new T.Matrix4();
  for (let k = 0; k < 170; k++) {
    const p = pos(t, r() * t.len, t.out * (o + 44 + r() * 70));
    // A road course folds back on itself: no tree where the track comes round again.
    const clear = !t.road || Math.abs(toTrack(t, p.x, p.y).d) > o + RUNOFF + 6;
    const sc = clear ? 0.7 + r() * 0.9 : 0;
    m4.makeScale(sc, sc, sc);
    m4.setPosition(p.x, 5 * sc, -p.y);
    trees.setMatrixAt(k, m4);
  }
  world.add(trees);
  for (let k = 0; k < 12; k++) {
    const an = r() * 6.28;
    const d = 700 + r() * 600;
    const m = new T.Mesh(
      new T.BoxGeometry(90 + r() * 120, 14, 40 + r() * 40),
      new T.MeshBasicMaterial({ color: K.cloud, fog: false }),
    );
    m.position.set(Math.cos(an) * d, 150 + r() * 80, Math.sin(an) * d);
    world.add(m);
  }
  return world;
}

interface Geo {
  p: number[];
  c: number[];
  i: number[];
}
type V3 = readonly [number, number, number];
function quad(g: Geo, p: V3, u: V3, v: V3, col: string): void {
  const n = g.p.length / 3;
  const c = new T.Color(col);
  g.p.push(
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
  for (let k = 0; k < 4; k++) g.c.push(c.r, c.g, c.b);
  g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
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
  const x = sx / 2;
  const y = sy / 2;
  const z = sz / 2;
  quad(g, [cx + x, cy - y, cz + z], [0, 0, -sz], [0, sy, 0], col);
  quad(g, [cx - x, cy - y, cz - z], [0, 0, sz], [0, sy, 0], col);
  quad(g, [cx - x, cy + y, cz + z], [sx, 0, 0], [0, 0, -sz], col);
  quad(g, [cx - x, cy - y, cz - z], [sx, 0, 0], [0, 0, sz], col);
  quad(g, [cx - x, cy - y, cz + z], [sx, 0, 0], [0, sy, 0], col);
  quad(g, [cx + x, cy - y, cz - z], [-sx, 0, 0], [0, sy, 0], col);
}
function geoMesh(g: Geo, mat: T.Material): T.Mesh {
  const b = new T.BufferGeometry();
  b.setAttribute('position', new T.Float32BufferAttribute(g.p, 3));
  b.setAttribute('color', new T.Float32BufferAttribute(g.c, 3));
  b.setIndex(g.i);
  b.computeVertexNormals();
  return new T.Mesh(b, mat);
}

const bodyMat = new T.MeshLambertMaterial({ vertexColors: true });
const hullMat = new T.MeshBasicMaterial({ color: K.ink, side: T.BackSide });
const shadowMat = new T.MeshBasicMaterial({
  color: K.ink,
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

/** One car: chunky body in the sponsor's paint, a black hull behind it for the outline, numbers. */
function carObject(look: ChaseLook, style: number): T.Group {
  const a = look.primary;
  const b = look.secondary;
  const grp = new T.Group();
  const g: Geo = { p: [], c: [], i: [] };
  box(g, 0, 0.47, 0, 5, 0.62, 2, a);
  box(g, 2.3, 0.47, 0, 0.45, 0.64, 2.03, b);
  box(g, -2.42, 0.98, 0, 0.14, 0.36, 1.9, K.ink);
  if (style === 0) {
    box(g, 1.25, 0.785, 0.35, 1.7, 0.02, 0.28, b);
    box(g, 1.25, 0.785, -0.35, 1.7, 0.02, 0.28, b);
  } else if (style === 1) box(g, 1.25, 0.785, 0, 1.7, 0.02, 0.7, b);
  else box(g, 1.7, 0.785, 0, 0.8, 0.02, 1.96, b);
  for (const sx of [1.55, -1.55])
    for (const sz of [1, -1]) box(g, sx, 0.33, sz * 0.93, 0.82, 0.66, 0.26, K.tire);
  box(g, -0.35, 1.03, 0, 2.4, 0.5, 1.72, K.glass);
  box(g, -0.35, 1.3, 0, 2.0, 0.07, 1.62, a);
  box(g, -2.5, 0.62, 0.8, 0.05, 0.13, 0.3, K.tail);
  box(g, -2.5, 0.62, -0.8, 0.05, 0.13, 0.3, K.tail);
  grp.add(geoMesh(g, bodyMat));
  const hull: Geo = { p: [], c: [], i: [] };
  box(hull, 0, 0.46, 0, 5.2, 0.76, 2.2, K.ink);
  box(hull, -0.35, 1.06, 0, 2.58, 0.66, 1.9, K.ink);
  grp.add(geoMesh(hull, hullMat));
  const nt = tex(128, 64, (c) => {
    c.fillStyle = a;
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = b;
    c.font = `62px ${font.display}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(look.num, 64, 36);
  });
  const at: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const q = (p: V3, u: V3, v: V3) => {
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
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  // Rear, roof, both doors.
  q([-2.515, 0.2, -0.5], [0, 0, 1.0], [0, 0.4, 0]);
  q([-1.15, 1.345, 0.55], [1.6, 0, 0], [0, 0, -1.1]);
  q([-0.95, 0.2, 1.008], [1.3, 0, 0], [0, 0.55, 0]);
  q([0.35, 0.2, -1.008], [-1.3, 0, 0], [0, 0.55, 0]);
  const ng = new T.BufferGeometry();
  ng.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  ng.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  ng.setIndex(idx);
  grp.add(new T.Mesh(ng, new T.MeshBasicMaterial({ map: nt })));
  const sh = new T.Mesh(new T.PlaneGeometry(5.8, 2.7), shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  grp.add(sh);
  grp.matrixAutoUpdate = false;
  return grp;
}

function disposeTree(o: T.Object3D): void {
  o.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.geometry.dispose();
    const mats: T.Material[] = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (mat === bodyMat || mat === hullMat || mat === shadowMat) continue;
      if (mat instanceof T.MeshBasicMaterial && mat.map) mat.map.dispose();
      mat.dispose();
    }
  });
}

interface Puff {
  sp: T.Sprite;
  life: number;
  max: number;
  spark: boolean;
  vx: number;
  vy: number;
  vz: number;
}

export function createChaseScreen(
  root: HTMLElement,
  opts: { audio: Audio; look(num: string): ChaseLook | undefined },
): ChaseScreen {
  const el = document.createElement('div');
  el.className = 'chase3d';
  el.hidden = true;
  const gl = document.createElement('canvas');
  const hud = document.createElement('canvas');
  const probe = document.createElement('div');
  probe.className = 'safe-probe';
  const pauseEl = document.createElement('div');
  pauseEl.className = 'overlay';
  pauseEl.hidden = true;
  pauseEl.innerHTML = `<div class="card"><h2 class="px">Paused</h2><p data-sub></p><button class="go px" data-resume>Resume</button><div class="row gap-top"><button class="ghost px" data-restart>Restart race</button><button class="ghost px" data-quit>Quit</button></div></div>`;
  el.append(gl, hud, probe, pauseEl);
  root.append(el);
  const pick = (sel: string): HTMLElement => {
    const n = pauseEl.querySelector<HTMLElement>(sel);
    if (!n) throw new Error(`chase screen: missing ${sel}`);
    return n;
  };
  const subEl = pick('[data-sub]');
  const resumeBtn = pick('[data-resume]');
  const restartBtn = pick('[data-restart]');
  const quitBtn = pick('[data-quit]');
  const maybeCtx = hud.getContext('2d');
  if (!maybeCtx) throw new Error('chase screen: no 2D canvas');
  const ctx: CanvasRenderingContext2D = maybeCtx;

  let renderer: T.WebGLRenderer | null = null;
  const scene = new T.Scene();
  scene.background = new T.Color(K.sky);
  scene.fog = new T.Fog(K.haze, 260, 1500);
  const cam = new T.PerspectiveCamera(58, 2, 0.5, 2600);
  scene.add(new T.HemisphereLight(0xffffff, 0x6a7a6a, 0.95));
  const sun = new T.DirectionalLight(0xffffff, 0.45);
  sun.position.set(0.4, 1, 0.3);
  scene.add(sun);

  let W = 0;
  let H = 0;
  let dpr = 1;
  let safe = { l: 0, r: 0, t: 0, b: 0 };
  let race: ChaseRace | null = null;
  let handlers: ChaseHandlers | null = null;
  let world: T.Group | null = null;
  let carObjs: T.Group[] = [];
  let looks: ChaseLook[] = [];
  /** The outline for the map: points round the lap and their bounds. */
  let map = { pts: [] as { x: number; y: number }[], cx: 0, cy: 0, w: 1, h: 1 };
  const smoke: Puff[] = [];
  let open = false;
  let paused = false;
  let bot = false;
  let acc = 0;
  let last = 0;
  let raf = 0;
  let overAt = -1;
  /** Frame rate this race, for the race log. */
  let frames = 0;
  let frameTime = 0;
  let slowFrames = 0;
  const viewStats = (): ViewStats => ({
    fps: frameTime > 0 ? frames / frameTime : 0,
    slow: frames > 0 ? slowFrames / frames : 0,
  });
  let shake = 0;
  let camH = 0;
  let prev: { x: number; y: number; h: number }[] = [];
  const inp: ChaseInput = { steer: 0, gas: 1, brake: 0 };
  let hold = 0;
  let steerId: number | null = null;
  let pedalId: number | null = null;
  let pedalX = 0;
  let x0 = 0;
  let steerRaw = 0;
  const keys = new Set<string>();
  let msg = { text: '', until: 0, color: color.ink as string };

  function resize(): void {
    W = el.clientWidth || window.innerWidth;
    H = el.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer?.setPixelRatio(dpr);
    renderer?.setSize(W, H, false);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    hud.width = Math.round(W * dpr);
    hud.height = Math.round(H * dpr);
    const cs = getComputedStyle(probe);
    safe = {
      l: parseFloat(cs.paddingLeft) || 0,
      r: parseFloat(cs.paddingRight) || 0,
      t: parseFloat(cs.paddingTop) || 0,
      b: parseFloat(cs.paddingBottom) || 0,
    };
  }
  /** The Gas pad's left edge: touches right of it are gas, the rest of that half is brake. */
  const gasLeft = () => W - safe.r - 12 - 150;
  const say = (text: string, secs: number, col: string = color.ink) => {
    msg = { text, until: performance.now() + secs * 1000, color: col };
  };

  function puff(at: T.Vector3, spark: boolean): void {
    let s = smoke.find((q) => q.life <= 0);
    if (!s) {
      if (smoke.length > 70) return;
      const sp = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false }));
      scene.add(sp);
      s = { sp, life: 0, max: 1, spark: false, vx: 0, vy: 0, vz: 0 };
      smoke.push(s);
    }
    s.life = s.max = spark ? 0.3 : 0.8;
    s.spark = spark;
    s.sp.material.color.set(spark ? K.spark : K.smoke);
    s.sp.position.copy(at);
    s.sp.visible = true;
    // Looks only: which way a spark flies doesn't touch the race.
    s.vx = spark ? (Math.random() - 0.5) * 12 : 0;
    s.vy = spark ? Math.random() * 6 : 1.2;
    s.vz = spark ? (Math.random() - 0.5) * 12 : 0;
  }

  function begin(run: ChaseRun): void {
    const t = chaseTrack(run.track, run.power);
    const entries = run.entries.map((e) => aiEntry(e.num, e.stars, e.car, run.level));
    entries.splice(run.playerSlot, 0, { num: run.playerNum, skill: 0.985, pace: 1 });
    race = createChaseRace({
      track: t,
      seed: run.seed,
      laps: run.laps,
      entries,
      playerSlot: run.playerSlot,
      cautions: run.cautions,
      ...(run.car ? { car: run.car } : {}),
    });
    bot = !!run.bot;
    if (world) {
      scene.remove(world);
      disposeTree(world);
    }
    world = buildWorld(t);
    const pts = Array.from({ length: 120 }, (_, k) => pos(t, (k / 120) * t.len, 0));
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    map = { pts, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
    scene.add(world);
    for (const o of carObjs) {
      scene.remove(o);
      disposeTree(o);
    }
    looks = race.cars.map(
      (c) => opts.look(c.num) ?? { primary: K.wall, secondary: K.ink, num: c.num },
    );
    carObjs = race.cars.map((c, i) => {
      const o = carObject(looks[i] ?? { primary: K.wall, secondary: K.ink, num: c.num }, i % 3);
      scene.add(o);
      return o;
    });
    prev = race.cars.map((c) => ({ x: c.x, y: c.y, h: c.h }));
    inp.steer = 0;
    inp.gas = 1;
    inp.brake = 0;
    steerRaw = 0;
    hold = 0;
    steerId = pedalId = null;
    camH = race.player.h;
    overAt = -1;
    frames = frameTime = slowFrames = 0;
    acc = 0;
    msg = { text: '', until: 0, color: color.ink };
  }

  function tick(r: ChaseRace): void {
    const t = r.t;
    const p = r.player;
    r.cars.forEach((c, i) => {
      const q = prev[i];
      if (q) {
        q.x = c.x;
        q.y = c.y;
        q.h = c.h;
      }
    });
    let input: ChaseInput | null = null;
    if (!bot) {
      const kd =
        (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0) -
        (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0);
      if (steerId === null) {
        const rate = (kd ? 3.2 : 9) * DT;
        steerRaw += Math.max(-rate, Math.min(rate, kd - steerRaw));
      }
      const shaped = Math.sign(steerRaw) * Math.pow(Math.abs(steerRaw), 1.35);
      inp.steer += (shaped - inp.steer) * Math.min(1, DT * 16);
      const onGas = pedalId !== null && pedalX >= gasLeft();
      const braking =
        (pedalId !== null && !onGas) ||
        keys.has('Space') ||
        keys.has('ShiftLeft') ||
        keys.has('KeyS') ||
        keys.has('ArrowDown');
      const gasKey = onGas || keys.has('ArrowUp') || keys.has('KeyW');
      // The brake comes on gradually, so a touch only checks the car.
      if (braking) {
        hold += DT;
        inp.brake = Math.min(1, 0.15 + hold / 0.7);
      } else {
        hold = 0;
        inp.brake = 0;
      }
      const want = braking ? 0 : gasKey || !r.green ? 1 : 0;
      inp.gas += Math.max(-6 * DT, Math.min(5 * DT, want - inp.gas));
      input = inp;
    }
    const lapWas = p.lap;
    stepChase(r, input);
    if (p.lap > lapWas && !r.over) handlers?.lap?.(r, viewStats());
    for (const e of r.events) {
      if (e.type === 'green') say('Green', 1.4, color.clear);
      else if (e.type === 'caution') say('Caution', 2.6, color.caution);
      else if (e.type === 'restart') {
        r.cars.forEach((c, i) => {
          const q = prev[i];
          if (q) {
            q.x = c.x;
            q.y = c.y;
            q.h = c.h;
          }
        });
        camH = p.h;
      } else if (e.type === 'wall' || e.type === 'hit') {
        const at = pose(t, e.x, e.y).P;
        at.y += 0.6;
        for (let k = 0; k < 4; k++) puff(at, true);
        const mine = e.type === 'wall' ? e.car === p.i : e.a === p.i || e.b === p.i;
        if (mine) shake = Math.min(1, e.mag * 0.25);
      }
    }
    r.events.length = 0;
    for (const c of r.cars)
      if (
        ((Math.abs(c.slip) > 0.085 && c.v > 9) || c.spin) &&
        Math.random() < (c.spin ? 0.8 : 0.4)
      ) {
        const at = pose(t, c.x - Math.cos(c.h) * 2.2, c.y - Math.sin(c.h) * 2.2).P;
        at.y += 0.4;
        puff(at, false);
      }
    if (p.lap === r.laps - 1 && r.green && !finalSaid) {
      finalSaid = true;
      say('Final lap', 2, color.flag);
    }
  }
  let finalSaid = false;

  function rr(x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(x: number, y: number, w: number, h: number): void {
    rr(x, y, w, h, 8);
    ctx.fillStyle = color.glass;
    ctx.fill();
    ctx.strokeStyle = color.outline;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  function label(
    txt: string,
    x: number,
    y: number,
    col: string = color.inkMuted,
    size = 10,
    align: CanvasTextAlign = 'left',
  ): void {
    ctx.font = `${size}px ${font.label}`;
    ctx.fillStyle = col;
    ctx.textAlign = align;
    ctx.fillText(txt, x, y);
  }
  function big(
    txt: string,
    x: number,
    y: number,
    size: number,
    col: string = color.ink,
    align: CanvasTextAlign = 'left',
  ): void {
    ctx.font = `${size}px ${font.display}`;
    ctx.fillStyle = col;
    ctx.textAlign = align;
    ctx.fillText(txt, x, y);
  }
  /** The pause button's box, top right beside the map. */
  const pauseBox = () => ({ x: W - safe.r - 12 - 150 - 8 - 44, y: safe.t + 12, w: 44, h: 44 });

  function drawHud(r: ChaseRace): void {
    const t = r.t;
    const p = r.player;
    const m = 12;
    const L = safe.l + m;
    const Rt = W - safe.r - m;
    const Tp = safe.t + m;
    const Bt = H - safe.b - m;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    // Position and lap
    panel(L, Tp, 148, 56);
    big(`P${p.place}`, L + 10, Tp + 43, 46, color.flag);
    big(`/${r.n}`, L + 14 + ctx.measureText(`P${p.place}`).width, Tp + 43, 22, color.inkMuted);
    label('LAP', L + 138, Tp + 20, color.inkMuted, 10, 'right');
    big(`${Math.min(r.laps, p.lap + 1)}/${r.laps}`, L + 138, Tp + 44, 26, color.ink, 'right');
    // Running order: the leader and the cars around you.
    const ord = r.order;
    const me = ord.indexOf(p);
    let rows = [0];
    const from = Math.max(1, Math.min(ord.length - 4, me - 1));
    for (let k = from; k < from + 4 && k < ord.length; k++) rows.push(k);
    if (me === 0) rows = [0, 1, 2, 3, 4].filter((k) => k < ord.length);
    panel(L, Tp + 62, 148, rows.length * 17 + 10);
    rows.forEach((k, row) => {
      const c = ord[k];
      if (!c) return;
      const y = Tp + 62 + 19 + row * 17;
      const mine = c === p;
      const lk = looks[c.i];
      big(String(k + 1), L + 26, y, 18, mine ? color.flag : color.inkMuted, 'right');
      ctx.fillStyle = lk?.primary ?? K.wall;
      ctx.fillRect(L + 32, y - 11, 5, 12);
      big(mine ? 'YOU' : `#${lk?.num ?? c.num}`, L + 42, y, 18, mine ? color.flag : color.ink);
      if (!mine) {
        const gap = (c.prog - p.prog) / Math.max(p.v, 12);
        big(`${gap > 0 ? '+' : ''}${gap.toFixed(1)}`, L + 138, y, 18, color.inkMuted, 'right');
      }
    });
    // Track map
    const mw = 150;
    const mh = 66;
    const mx = Rt - mw;
    panel(mx, Tp, mw, mh);
    const sc = Math.min((mw - 22) / map.w, (mh - 20) / map.h);
    ctx.save();
    ctx.translate(mx + mw / 2, Tp + mh / 2);
    ctx.scale(sc, -sc);
    ctx.translate(-map.cx, -map.cy);
    ctx.beginPath();
    map.pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.strokeStyle = K.mapTrack;
    ctx.lineWidth = 5 / sc;
    ctx.stroke();
    for (const c of r.cars) {
      if (c === p) continue;
      ctx.fillStyle = looks[c.i]?.primary ?? K.wall;
      ctx.fillRect(c.x - 1.6 / sc, c.y - 1.6 / sc, 3.2 / sc, 3.2 / sc);
    }
    ctx.fillStyle = color.outline;
    ctx.fillRect(p.x - 3.6 / sc, p.y - 3.6 / sc, 7.2 / sc, 7.2 / sc);
    ctx.fillStyle = color.flag;
    ctx.fillRect(p.x - 2.6 / sc, p.y - 2.6 / sc, 5.2 / sc, 5.2 / sc);
    ctx.restore();
    // Lap times under the map: the last lap (green when it's your best) and your best.
    const st = r.stats;
    const lt = (v: number) => (v > 0 ? v.toFixed(2) : '--.--');
    panel(mx, Tp + mh + 6, mw, 26);
    label('LAST', mx + 8, Tp + mh + 23, color.inkMuted, 9);
    big(
      lt(st.lastLap),
      mx + 72,
      Tp + mh + 25,
      18,
      st.lastLap > 0 && st.lastLap <= st.bestLap ? color.clear : color.ink,
      'right',
    );
    label('BEST', mx + 80, Tp + mh + 23, color.inkMuted, 9);
    big(lt(st.bestLap), mx + mw - 6, Tp + mh + 25, 18, color.flag, 'right');
    // Pause
    const pb = pauseBox();
    panel(pb.x, pb.y, pb.w, pb.h);
    ctx.fillStyle = color.ink;
    ctx.fillRect(pb.x + 14, pb.y + 12, 5, 20);
    ctx.fillRect(pb.x + 25, pb.y + 12, 5, 20);
    // Speed: a small chip, with a line under it in the draft.
    const sx = W / 2;
    rr(sx - 46, Bt - 30, 92, 30, 8);
    ctx.fillStyle = K.pad;
    ctx.fill();
    big(String(Math.round((p.v / t.vmax) * t.mph)), sx + 6, Bt - 9, 24, color.ink, 'right');
    label('MPH', sx + 11, Bt - 11, color.inkMuted, 9);
    if (p.draft > 0.03) {
      ctx.fillStyle = color.draft;
      ctx.fillRect(sx - 38, Bt - 5, 76 * Math.min(1, p.draft), 3);
    }
    if (!bot) {
      // Pedals: Gas far right, Brake beside it.
      const gw = 144;
      const bh = 104;
      const gx = Rt - gw;
      const by = Bt - bh;
      const bw = 118;
      const bx = gx - 10 - bw;
      rr(gx, by, gw, bh, 12);
      ctx.fillStyle = inp.gas > 0.05 ? `${K.gas}${0.35 + inp.gas * 0.5})` : K.pad;
      ctx.fill();
      ctx.strokeStyle = K.padLine;
      ctx.lineWidth = 2;
      ctx.stroke();
      big('GAS', gx + gw / 2, by + bh / 2 + 12, 40, color.white, 'center');
      rr(bx, by + 20, bw, bh - 20, 12);
      ctx.fillStyle = inp.brake > 0 ? `${K.brake}${0.45 + inp.brake * 0.5})` : K.pad;
      ctx.fill();
      ctx.stroke();
      big('BRAKE', bx + bw / 2, by + 20 + (bh - 20) / 2 + 10, 30, color.white, 'center');
      label('DAMAGE', bx, by - 4, color.inkMuted, 9);
      ctx.fillStyle = K.barBack;
      ctx.fillRect(bx + 58, by - 12, 60, 8);
      ctx.fillStyle = p.damage > 60 ? color.danger : color.flag;
      ctx.fillRect(bx + 58, by - 12, (60 * p.damage) / 100, 8);
      // Steering: a wide bar, the knob follows your thumb.
      const lw = 250;
      const lh = 64;
      const ly = Bt - lh;
      rr(L, ly, lw, lh, 14);
      ctx.fillStyle = K.pad;
      ctx.fill();
      ctx.strokeStyle = K.padLine;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = K.padLine;
      ctx.fillRect(L + lw / 2 - 1, ly + 10, 2, lh - 20);
      const kx = L + lw / 2 - steerRaw * (lw / 2 - 44);
      ctx.fillStyle = Math.abs(p.slip) > 0.12 ? color.danger : color.flag;
      rr(kx - 26, ly + 8, 52, lh - 16, 10);
      ctx.fill();
      ctx.strokeStyle = color.outline;
      ctx.stroke();
      label('STEER', L + 4, ly - 8, color.inkMuted, 9);
    }
    if (!r.green) {
      const n = Math.ceil(r.greenAt - r.time);
      if (r.stats.cautions) label('RESTART', W / 2, H * 0.36 - 58, color.flag, 12, 'center');
      big(String(n), W / 2, H * 0.36, 72, color.flag, 'center');
      if (!bot) label('HOLD GAS FOR THE GREEN', W / 2, H * 0.36 + 20, color.ink, 11, 'center');
    } else if (performance.now() < msg.until) {
      ctx.font = `34px ${font.display}`;
      const w = ctx.measureText(msg.text).width + 28;
      panel(W / 2 - w / 2, Tp, w, 42);
      big(msg.text, W / 2, Tp + 31, 34, msg.color, 'center');
    }
  }

  const m4 = new T.Matrix4();
  const worldUp = new T.Vector3(0, 1, 0);
  function frame(now: number): void {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const r = race;
    if (!r || !renderer) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (!paused) {
      if (dt > 0) {
        frames++;
        frameTime += dt;
        if (dt > 1 / 45) slowFrames++;
      }
      acc += dt;
      let n = 0;
      while (acc >= DT && n++ < 5) {
        tick(r);
        acc -= DT;
      }
      if (n >= 5) acc = 0;
    }
    const alpha = paused ? 1 : acc / DT;
    const t = r.t;
    const p = r.player;
    let mine: Pose | null = null;
    let mineH = 0;
    const near: number[] = [];
    r.cars.forEach((c, i) => {
      const q = prev[i] ?? c;
      const x = q.x + (c.x - q.x) * alpha;
      const y = q.y + (c.y - q.y) * alpha;
      let dh = c.h - q.h;
      if (dh > Math.PI) dh -= 2 * Math.PI;
      if (dh < -Math.PI) dh += 2 * Math.PI;
      const h = q.h + dh * alpha;
      const ps = pose(t, x, y);
      const F = ps.dir(h);
      const Rv = new T.Vector3().crossVectors(F, ps.N).normalize();
      const Nn = new T.Vector3().crossVectors(Rv, F);
      m4.makeBasis(F, Nn, Rv);
      m4.setPosition(ps.P);
      const o = carObjs[i];
      if (o) {
        o.matrix.copy(m4);
        o.matrixWorldNeedsUpdate = true;
      }
      if (c === p) {
        mine = ps;
        mineH = h;
      } else near.push(Math.hypot(c.x - p.x, c.y - p.y));
    });
    for (const s of smoke) {
      if (s.life <= 0) {
        s.sp.visible = false;
        continue;
      }
      if (!paused) s.life -= dt;
      const a = Math.max(0, s.life / s.max);
      s.sp.position.x += s.vx * dt;
      s.sp.position.y += s.vy * dt;
      s.sp.position.z += s.vz * dt;
      const sz = s.spark ? 0.35 : 1.2 + (1 - a) * 3.5;
      s.sp.scale.set(sz, sz, 1);
      s.sp.material.opacity = s.spark ? a : a * 0.45;
    }
    const at = mine as Pose | null;
    if (at) {
      // The camera sits behind and above, a beat late on the car's turns so you see it rotate.
      let d = mineH - camH;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      camH += d * Math.min(1, dt * 6.5);
      const Fc = at.dir(camH);
      const sp = p.v / t.vmax;
      const upv = worldUp.clone().lerp(at.N, 0.75).normalize();
      cam.position
        .copy(at.P)
        .addScaledVector(Fc, -(7.2 + sp * 1.6))
        .addScaledVector(upv, 3.1);
      if (shake > 0.01) {
        cam.position.x += (Math.random() - 0.5) * shake * 0.5;
        cam.position.y += (Math.random() - 0.5) * shake * 0.5;
      }
      shake *= Math.exp(-dt * 9);
      cam.up.copy(upv);
      cam.lookAt(at.P.clone().addScaledVector(Fc, 9).addScaledVector(upv, 0.4));
      const fov = 56 + 13 * sp * sp;
      if (Math.abs(cam.fov - fov) > 0.05) {
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
    }
    renderer.render(scene, cam);
    drawHud(r);
    if (paused || r.over) opts.audio.idle();
    else
      opts.audio.engine(
        p.v / t.vmax,
        p.gas > 0.5,
        Math.min(1, near.filter((d) => d < 30).length / 6),
      );
    // The flag: let the cars roll a moment, then hand the result over.
    if (r.over && overAt < 0) overAt = now;
    if (r.over && overAt >= 0 && now - overAt > 1300 && handlers) {
      const h = handlers;
      handlers = null;
      h.done(r, viewStats());
    }
  }

  function pause(): void {
    const r = race;
    if (!open || paused || !r || r.over) return;
    paused = true;
    steerId = pedalId = null;
    opts.audio.idle();
    subEl.textContent = r.green
      ? `Lap ${Math.min(r.laps, r.player.lap + 1)} of ${r.laps}, running P${r.player.place}.`
      : 'Lined up and waiting for green.';
    restartBtn.hidden = !handlers?.restart;
    quitBtn.textContent = handlers?.quitLabel ?? 'Quit';
    pauseEl.hidden = false;
    resumeBtn.focus({ preventScroll: true });
  }
  function resume(): void {
    paused = false;
    acc = 0;
    pauseEl.hidden = true;
  }
  resumeBtn.addEventListener('click', resume);
  restartBtn.addEventListener('click', () => {
    const again = handlers?.restart;
    if (!again) return;
    handlers?.left?.(race, viewStats());
    begin(again());
    finalSaid = false;
    resume();
  });
  quitBtn.addEventListener('click', () => {
    const h = handlers;
    handlers = null;
    resume();
    h?.quit(race, viewStats());
  });

  const point = (e: PointerEvent) => {
    const b = el.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  hud.addEventListener('pointerdown', (e) => {
    if (paused) return;
    const l = point(e);
    const pb = pauseBox();
    if (l.x >= pb.x && l.x <= pb.x + pb.w && l.y >= pb.y && l.y <= pb.y + pb.h) {
      pause();
      return;
    }
    try {
      hud.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety; the race drives without it.
    }
    if (l.x < W * 0.5 && steerId === null) {
      steerId = e.pointerId;
      x0 = l.x;
      steerRaw = 0;
    } else if (l.x >= W * 0.5 && pedalId === null) {
      pedalId = e.pointerId;
      pedalX = l.x;
    }
    e.preventDefault();
  });
  hud.addEventListener('pointermove', (e) => {
    const l = point(e);
    if (e.pointerId === pedalId) {
      pedalX = l.x;
      return;
    }
    if (e.pointerId !== steerId) return;
    // The thumb's start point follows it past full lock, so turning back answers at once.
    const reach = 78;
    let r = -(l.x - x0) / reach;
    if (r > 1) {
      x0 = l.x + reach;
      r = 1;
    }
    if (r < -1) {
      x0 = l.x - reach;
      r = -1;
    }
    steerRaw = r;
    e.preventDefault();
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId === steerId) steerId = null;
    if (e.pointerId === pedalId) pedalId = null;
  };
  hud.addEventListener('pointerup', lift);
  hud.addEventListener('pointercancel', lift);
  const DRIVE_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  window.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (paused) resume();
      else pause();
      return;
    }
    if (paused) return;
    keys.add(e.code);
    if (DRIVE_KEYS.includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('resize', () => {
    if (open) resize();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });

  return {
    get open() {
      return open;
    },
    get race() {
      return race;
    },
    run(run, h) {
      handlers = h;
      renderer ??= new T.WebGLRenderer({
        canvas: gl,
        antialias: true,
        powerPreference: 'high-performance',
      });
      el.hidden = false;
      open = true;
      paused = false;
      pauseEl.hidden = true;
      finalSaid = false;
      keys.clear();
      resize();
      begin(run);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    },
    close() {
      open = false;
      cancelAnimationFrame(raf);
      el.hidden = true;
      pauseEl.hidden = true;
      opts.audio.idle();
    },
  };
}

export type { ChaseCar };
