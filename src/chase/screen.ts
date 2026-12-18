/**
 * The chase-view race screen: the 3D world (three.js), the HUD, the thumb
 * controls, the pause card and the loop that runs one race. The game mounts it
 * over its own screens; it decides what a race is (track, field, laps) and
 * what happens when it ends.
 */
import { bankAt } from './banking';
import { hAt, slopeAt } from './hills';
import { groundAt, terrainMesh } from './terrain';
import './chase.css';
import * as T from 'three';
import type { Difficulty, DriverStyle } from '../sim';
import type { Track } from '../sim/track';
import type { Audio } from '../audio/audio';
import { color, font } from '../ui/tokens';
import { CHASE3D as K, VENUE3D, shade } from '../render/palette';
import { venueFor, type Venue } from './venue';
import { contrast } from '../game/logo-view';
import { CHASE } from './tuning';
import type { LogoIcon } from '../data/logos';
import {
  BRAKE_LIGHTS,
  bodyMat,
  brakeMat,
  carObject,
  hullMat,
  shadowMat,
  type CarBody,
} from './car-model';
import { radioCall, settingText } from '../career/balance';
import {
  adjustSetup,
  aiEntry,
  canAdjust,
  CHASE_ADJUST,
  chaseTrack,
  createChaseRace,
  DT,
  limits,
  lineD,
  pos,
  stepChase,
  tangent,
  toTrack,
  type ChaseCar,
  type ChaseInput,
  type ChaseRace,
  type ChaseTrack,
} from './sim';
import type { ViewStats } from './run-log';
import { createLessons, lessonTip, updateLessons, type Lessons } from '../ui/chase-lessons';

/** How a car is painted. */
export interface ChaseLook {
  primary: string;
  secondary: string;
  /** The number shown on it. */
  num: string;
  /** The sponsor's name and logo, for the spoiler, banner and hood. */
  name?: string;
  logo?: LogoIcon;
  /** The driver's name for the running order: a last name, or yours. */
  driver?: string;
}

/** One race for the screen to run. */
export interface ChaseRun {
  track: Track;
  seed: number;
  laps: number;
  playerSlot: number;
  level: Difficulty;
  /** The AI cars in grid order (your car's slot is skipped): number, stars, team car pace. */
  entries: {
    num: string;
    stars: number;
    car: number;
    grip?: number;
    style?: DriverStyle;
    balance?: number;
  }[];
  playerNum: string;
  /** Your car: top speed, grip, how easily it damages. */
  car?: { speed: number; grip: number; damage: number };
  /** Your car's setup: step (-2 low to 2 high) and the crew chief's quality. */
  setup?: { step: number; quality: number };
  /**
   * Tight or loose (Legend career): your setting, the rounds it misses the
   * ideal by (+ loose, - tight) and how sharp the crew's radio read is.
   */
  balance?: { setting: number; miss: number; read: 0 | 1 | 2 };
  /** The series' car: lower series are slower. */
  power: number;
  cautions: boolean;
  /** The test driver takes your car (checks without hands). */
  bot?: boolean;
  /** The series' car body (the regional stock car when left out). */
  body?: CarBody;
  /** Learn to drive: lessons that wait for you to gas, steer, brake and draft. */
  lessons?: boolean;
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
/** The share of a hill's grade the chase camera tilts with. */
const HILL_CAM = 0.45;
function heightAt(t: ChaseTrack, s: number, d: number): number {
  return Math.max(0, d + t.o + t.apron) * Math.tan(bankAt(t, s)) + hAt(t.hill, s);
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
  // Up and down the hills: the nose follows the grade.
  const T3 = new T.Vector3(Math.cos(ta), slopeAt(t.hill, tc.s), -Math.sin(ta)).normalize();
  const up = Math.max(0, tc.d + t.o + t.apron);
  const O3 =
    up > 0
      ? new T.Vector3(ox * Math.cos(b), Math.sin(b), -oy * Math.cos(b))
      : new T.Vector3(ox, 0, -oy);
  const N = new T.Vector3().crossVectors(O3, T3).normalize();
  return {
    P: new T.Vector3(x, up * Math.tan(b) + hAt(t.hill, tc.s), -y),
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

function buildWorld(t: ChaseTrack, v: Venue): T.Group {
  const world = new T.Group();
  const o = t.o;
  const lit = VENUE3D[v.time].light;
  // Away from the track the night is dark; the racing surface stays lit.
  const far = (c: string) => shade(c, lit);
  const near = (c: string) => shade(c, Math.max(lit, 0.82));
  const [grassA, grassB] = VENUE3D.grass[v.grass];
  const surf = VENUE3D[v.surface];
  const grass = tex(
    64,
    8,
    (g) => {
      g.fillStyle = far(grassA);
      g.fillRect(0, 0, 64, 8);
      g.fillStyle = far(grassB);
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
  ground.position.y = t.hill ? -1 : t.road ? -0.15 : -0.06;
  world.add(ground);
  if (t.hill) {
    // Hills: the land rises and falls with the road.
    const land = grass.clone();
    land.repeat.set(1, 1);
    land.needsUpdate = true;
    world.add(
      terrainMesh(
        t,
        new T.MeshBasicMaterial({
          map: land,
          polygonOffset: true,
          polygonOffsetFactor: 4,
          polygonOffsetUnits: 8,
        }),
      ),
    );
  }
  // The road's right edge: the wall on an oval, a painted line on a road course.
  const hiEdge = t.road ? o - 0.18 : o;
  if (!t.road) {
    world.add(strip(t, -o - t.apron - 0.45, -o - t.apron, flat(near(K.inner))));
    world.add(strip(t, -o - t.apron, -o - 0.18, flat(near(surf.apron))));
  } else world.add(strip(t, o - 0.18, o + 0.18, flat(near(K.line))));
  world.add(strip(t, -o - 0.18, -o + 0.18, flat(near(K.line))));
  const road = flat(near(surf.road));
  const groove = flat(near(surf.groove));
  if (!t.pack) {
    // The dark groove follows the line a good lap takes (up by the wall on a wall-groove track).
    const g0 = (s: number) =>
      Math.min(t.road ? o - 2.6 : o - 2.4, Math.max(-o + 2.6, lineD(t, s, 0) + (t.road ? 0 : 0.4)));
    world.add(strip(t, -o + 0.18, (s) => g0(s) - 2.3, road));
    world.add(
      strip(
        t,
        (s) => g0(s) - 2.3,
        (s) => g0(s) + 2.3,
        groove,
      ),
    );
    world.add(strip(t, (s) => g0(s) + 2.3, hiEdge, road));
  } else {
    // Superspeedway: lanes, no groove.
    let a = -o + 0.18;
    for (let l = 0; l < 4; l++) {
      const b = l === 3 ? o : limits(t).loTrack + 0.6 + l * 3.3 + 1.65;
      world.add(strip(t, a, b - 0.12, road));
      if (l < 3) world.add(strip(t, b - 0.12, b + 0.12, flat(near(K.seam))));
      a = b + 0.12;
    }
  }
  if (v.concreteTurns) {
    // Concrete laid through the turns, asphalt down the straights.
    const conc = new T.MeshBasicMaterial({
      color: near(VENUE3D.concrete.road),
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const u of t.turns)
      world.add(strip(t, -o + 0.18, hiEdge, conc, { range: [u.s0 - 6, u.s1 + 6] }));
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
  const wallMat = new T.MeshBasicMaterial({
    map: wallT,
    side: T.DoubleSide,
    color: near('#ffffff'),
  });
  if (t.road) {
    // Grass either side, then a low barrier.
    for (const side of [1, -1]) {
      const d = side * (o + RUNOFF);
      world.add(
        strip(t, 0, 0, wallMat, {
          u: 96,
          pa: (s) => P3(t, s, d, t.hill ? -0.5 : 0),
          pb: (s) => P3(t, s, d, 1),
        }),
      );
    }
  } else {
    world.add(
      strip(t, 0, 0, wallMat, {
        u: 96,
        pa: (s) => P3(t, s, o, 0),
        pb: (s) => P3(t, s, o, 1.25),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(near(K.wallTop)), {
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
      strip(t, 0, 0, flat(far(K.berm)), {
        step: 8,
        pa: (s) => P3(t, s, o + 0.5, 0),
        pb: (s) => {
          const p = pos(t, s, o + 36);
          return new T.Vector3(p.x, 0, -p.y);
        },
      }),
    );
  }
  // Start line (Indianapolis: a yard of bricks).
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
  const lineAt = (s0: number, s1: number, mat: T.Material) => {
    const at: number[] = [];
    for (const [d, s] of [
      [-o, s0],
      [o, s0],
      [-o, s1],
      [o, s1],
    ] as const) {
      const p = P3(t, s, d, 0.03);
      at.push(p.x, p.y, p.z);
    }
    const lg = new T.BufferGeometry();
    lg.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    lg.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    lg.setIndex([0, 1, 2, 1, 3, 2]);
    world.add(new T.Mesh(lg, mat));
  };
  const onTop = {
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  };
  if (v.bricks) {
    const bricks = tex(
      64,
      16,
      (g) => {
        g.fillStyle = VENUE3D.bricks;
        g.fillRect(0, 0, 64, 16);
        g.fillStyle = shade(VENUE3D.bricks, 0.7);
        for (let y = 0; y < 16; y += 4) g.fillRect(0, y, 64, 1);
        for (let y = 0; y < 16; y += 4)
          for (let x = (y / 4) % 2 ? 4 : 0; x < 64; x += 8) g.fillRect(x, y, 1, 4);
      },
      t.W / 3,
      1,
    );
    lineAt(t.sf - 1.6, t.sf + 1.6, new T.MeshBasicMaterial({ map: bricks, ...onTop }));
  } else lineAt(t.sf - 1, t.sf + 1, new T.MeshBasicMaterial({ map: chk, ...onTop }));
  // A fixed sequence, so the crowd and the scenery are the same every race.
  let seed = 9;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const crowd = tex(256, 64, (g) => {
    g.fillStyle = far(K.stand);
    g.fillRect(0, 0, 256, 64);
    for (let y = 4; y < 60; y += 6)
      for (let x = 2; x < 256; x += 5)
        if (r() < 0.82) {
          g.fillStyle = far(K.crowd[Math.floor(r() * K.crowd.length)] ?? K.stand);
          g.fillRect(x, y, 3, 4);
        }
  });
  const crowdMat = new T.MeshBasicMaterial({ map: crowd, side: T.DoubleSide });
  // Off the road: on the ground, which rises and falls with it on a hilly track.
  const flatAt = (s: number, d: number, y: number) => {
    const p = pos(t, s, d);
    return new T.Vector3(p.x, y + hAt(t.hill, s), -p.y);
  };
  /** How far the stands reach back from the wall, by their height. */
  const depth = (h: number) => 6 + h * 0.85;
  const st = (off: number) => t.out * (o + (t.road ? RUNOFF : 0) + off);
  /** A grandstand over part of the lap: seats rising away from the track, a back wall, suites on top. */
  const stand = (from: number, to: number, h: number, suites: boolean) => {
    if (h <= 0 || to - from < 20) return;
    const top = heightAt(t, (from + to) / 2, o) - hAt(t.hill, (from + to) / 2) + 2;
    const back = 13 + depth(h);
    const range = [from, to] as const;
    world.add(
      strip(t, 0, 0, crowdMat, {
        u: 40,
        range,
        pa: (s) => flatAt(s, st(13), top),
        pb: (s) => flatAt(s, st(back), top + h),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(far(K.stand)), {
        range,
        pa: (s) => flatAt(s, st(13), 0),
        pb: (s) => flatAt(s, st(13), top),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(far(K.pit)), {
        range,
        pa: (s) => flatAt(s, st(back), top + h + (suites ? 6 : 0)),
        pb: (s) => flatAt(s, st(back + 0.5), 0),
      }),
    );
    if (suites)
      world.add(
        strip(t, 0, 0, flat(v.lights ? VENUE3D.window : far(K.glass)), {
          range,
          pa: (s) => flatAt(s, st(back - 0.4), top + h + 1),
          pb: (s) => flatAt(s, st(back - 0.4), top + h + 5),
        }),
      );
  };
  // Stands along the stretches between turns (the frontstretch is the one with the line), and round the turns.
  const stretches: { from: number; to: number }[] = [];
  t.turns.forEach((u, k) => {
    const next = t.turns[(k + 1) % t.turns.length];
    if (!next) return;
    const from = u.s1 + 14;
    // Only the last turn's stretch runs over the line; two turns back to back (a
    // road course's hairpin in two arcs) have no stretch between them at all,
    // not one the whole way round the lap (stands everywhere, through the track).
    const to = next.s0 - 14 + (k === t.turns.length - 1 ? t.len : 0);
    if (to - from < 60) return;
    stretches.push({ from, to });
  });
  const has = (x: { from: number; to: number }, s: number) =>
    (s >= x.from && s <= x.to) || (s + t.len >= x.from && s + t.len <= x.to);
  const front = stretches.find((x) => has(x, t.sf));
  const longest = stretches
    .filter((x) => x !== front)
    .reduce<{ from: number; to: number } | undefined>(
      (a, x) => (!a || x.to - x.from > a.to - a.from ? x : a),
      undefined,
    );
  for (const x of stretches) {
    const h = x === front ? v.stands.front : x === longest ? v.stands.back : v.stands.turns;
    stand(x.from, x.to, h, x === front && v.suites);
  }
  if (v.stands.turns > 0 && !t.road)
    for (const u of t.turns) stand(u.s0 - 14, u.s1 + 14, v.stands.turns, false);
  // Infield along the frontstretch: pit road, its wall, haulers, the scoring pylon.
  const first = t.turns[0];
  const last = t.turns[t.turns.length - 1];
  const inn = (off: number) => -t.out * (o + t.apron + (t.road ? RUNOFF + 1 : 0) + off);
  const room = t.road ? 99 : t.R - o - t.apron;
  if (first && last && room > 16) {
    const range = [last.s1 - t.len + 18, first.s0 - 18] as const;
    world.add(
      strip(t, 0, 0, flat(near(K.pit)), {
        range,
        pa: (s) => flatAt(s, inn(3), 0.02),
        pb: (s) => flatAt(s, inn(10), 0.02),
      }),
    );
    world.add(
      strip(t, 0, 0, flat(near(K.wall)), {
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
        m.position.set(p.x, 1.8 + hAt(t.hill, s), -p.y);
        m.rotation.y = tangent(t, s);
        world.add(m);
      }
      const at = pos(t, t.sf, inn(26));
      const lift = hAt(t.hill, t.sf);
      if (v.pagoda) {
        // A tiered tower by the line.
        const [wallC, roofC] = VENUE3D.pagoda;
        for (let k = 0; k < 4; k++) {
          const w = 16 - k * 3;
          const box = new T.Mesh(
            new T.BoxGeometry(w, 7, w * 0.6),
            new T.MeshLambertMaterial({ color: wallC }),
          );
          box.position.set(at.x, 3.5 + k * 8 + lift, -at.y);
          box.rotation.y = tangent(t, t.sf);
          world.add(box);
          const roof = new T.Mesh(
            new T.BoxGeometry(w + 3, 1, w * 0.6 + 3),
            new T.MeshLambertMaterial({ color: roofC }),
          );
          roof.position.set(at.x, 7.5 + k * 8 + lift, -at.y);
          roof.rotation.y = tangent(t, t.sf);
          world.add(roof);
        }
      } else {
        const py = new T.Mesh(
          new T.BoxGeometry(1.8, 16, 1.8),
          new T.MeshLambertMaterial({ color: K.pylon }),
        );
        py.position.set(at.x, 8 + lift, -at.y);
        world.add(py);
        const pt = new T.Mesh(
          new T.BoxGeometry(2.2, 1.6, 2.2),
          new T.MeshBasicMaterial({ color: K.inner }),
        );
        pt.position.set(at.x, 16.4 + lift, -at.y);
        world.add(pt);
      }
    }
  }
  // The middle of the infield, and how big it is.
  const ring = Array.from({ length: 96 }, (_, k) => pos(t, (k / 96) * t.len, 0));
  const xs = ring.map((q) => q.x);
  const ys = ring.map((q) => q.y);
  const box = {
    cx: (Math.min(...xs) + Math.max(...xs)) / 2,
    cy: (Math.min(...ys) + Math.max(...ys)) / 2,
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
  // Water in the infield: Lake Lloyd at Daytona, a lake at Michigan, the pond at The Handle.
  if ((v.lake || v.pond) && !t.road) {
    const back = t.sf + t.len / 2;
    const toward = pos(t, back, 0);
    const k = v.lake ? 0.32 : 0.18;
    const lake = new T.Mesh(
      new T.CircleGeometry(1, 40),
      new T.MeshBasicMaterial({ color: far(VENUE3D.water) }),
    );
    lake.rotation.x = -Math.PI / 2;
    lake.scale.set(box.w * k * 0.5, box.h * k * 0.6, 1);
    lake.position.set(
      box.cx + (toward.x - box.cx) * 0.3,
      0.05,
      -(box.cy + (toward.y - box.cy) * 0.3),
    );
    world.add(lake);
  }
  // Charlotte's giant screen, outside the backstretch.
  if (v.screen && longest) {
    const s = (longest.from + longest.to) / 2;
    const p = pos(t, s, st(30));
    const scr = new T.Group();
    const frame = new T.Mesh(
      new T.BoxGeometry(70, 26, 2),
      new T.MeshLambertMaterial({ color: VENUE3D.screen }),
    );
    frame.position.y = 30;
    const glow = new T.Mesh(
      new T.PlaneGeometry(66, 22),
      new T.MeshBasicMaterial({ color: VENUE3D.screenGlow, side: T.DoubleSide }),
    );
    glow.position.set(0, 30, -1.1 * t.out);
    for (const x of [-24, 24]) {
      const leg = new T.Mesh(
        new T.BoxGeometry(2, 18, 2),
        new T.MeshLambertMaterial({ color: VENUE3D.pole }),
      );
      leg.position.set(x, 9, 0);
      scr.add(leg);
    }
    scr.add(frame, glow);
    scr.position.set(p.x, 0, -p.y);
    scr.rotation.y = tangent(t, s);
    world.add(scr);
  }
  // Phoenix: fans on the hill outside turns 1 and 2.
  if (v.hillside) {
    const u = t.turns[1] ?? t.turns[0];
    if (u) {
      const s = (u.s0 + u.s1) / 2;
      // On a road course the hill sits back past the runoff, on the ground there, with the crowd small on it.
      const p = pos(t, s, st(t.road ? 95 : 70));
      const fans = t.road ? crowd.clone() : crowd;
      if (t.road) {
        fans.wrapS = fans.wrapT = T.RepeatWrapping;
        fans.repeat.set(10, 3);
        fans.needsUpdate = true;
      }
      const hill = new T.Mesh(
        new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new T.MeshBasicMaterial({ map: fans }),
      );
      if (t.road) hill.scale.set(64, 14, 40);
      else hill.scale.set(80, 22, 50);
      hill.position.set(p.x, t.road ? groundAt(t, p.x, p.y) - 3 : 0, -p.y);
      hill.rotation.y = tangent(t, s);
      world.add(hill);
    }
  }
  // The observation tower, inside the stadium section: past the hairpin at the
  // end of the longest straight, on the infield side and clear of the track.
  if (v.tower && longest) {
    const s = longest.to + 40;
    let d = -t.out * (o + RUNOFF + 30);
    for (let k = 0; k < 12; k++) {
      const q = pos(t, s, d);
      if (Math.abs(toTrack(t, q.x, q.y).d) > o + RUNOFF + 14) break;
      d -= t.out * 8;
    }
    const q = pos(t, s, d);
    const [shaftC, veilC] = VENUE3D.tower;
    const g = new T.Group();
    const shaft = new T.Mesh(
      new T.CylinderGeometry(1.6, 2.2, 64, 8),
      new T.MeshLambertMaterial({ color: far(shaftC) }),
    );
    shaft.position.y = 32;
    const deck = new T.Mesh(
      new T.CylinderGeometry(7, 5, 4, 12),
      new T.MeshLambertMaterial({ color: far(shaftC) }),
    );
    deck.position.y = 64;
    const veil = new T.Mesh(
      new T.ConeGeometry(11, 60, 12, 1, true),
      new T.MeshBasicMaterial({ color: far(veilC), side: T.DoubleSide, wireframe: true }),
    );
    veil.position.y = 32;
    g.add(shaft, deck, veil);
    g.position.set(q.x, groundAt(t, q.x, q.y), -q.y);
    world.add(g);
  }
  // Light towers round the outside for a race under the lights.
  if (v.lights && !t.road) {
    const pole = new T.MeshLambertMaterial({ color: VENUE3D.pole });
    const lamp = new T.MeshBasicMaterial({ color: VENUE3D.lamp, fog: false });
    const out = 13 + depth(Math.max(v.stands.front, v.stands.back, v.stands.turns)) + 6;
    for (let s = 0; s < t.len; s += 70) {
      const p = pos(t, s, st(out));
      const m = new T.Mesh(new T.BoxGeometry(1.2, 44, 1.2), pole);
      m.position.set(p.x, 22, -p.y);
      world.add(m);
      const l = new T.Mesh(new T.BoxGeometry(6, 2.5, 1.5), lamp);
      l.position.set(p.x, 44, -p.y);
      l.rotation.y = tangent(t, s);
      world.add(l);
    }
  }
  // Trees outside: pines, round woods, palms or desert scrub, by the place.
  const kind =
    v.skyline === 'palms'
      ? 'palm'
      : v.grass === 'desert'
        ? 'scrub'
        : v.skyline === 'woods' || v.skyline === 'hills' || v.skyline === 'fields'
          ? 'round'
          : 'pine';
  const count = v.skyline === 'flat' || v.skyline === 'fields' ? 60 : kind === 'scrub' ? 70 : 170;
  const treeGeo =
    kind === 'round'
      ? new T.IcosahedronGeometry(4, 0)
      : kind === 'palm'
        ? new T.ConeGeometry(4.5, 2.4, 6)
        : kind === 'scrub'
          ? new T.IcosahedronGeometry(2, 0)
          : new T.ConeGeometry(3.2, 10, 6);
  const trees = new T.InstancedMesh(
    treeGeo,
    new T.MeshLambertMaterial({
      color: far(
        kind === 'palm'
          ? VENUE3D.palm
          : kind === 'scrub'
            ? VENUE3D.mesa
            : kind === 'round'
              ? VENUE3D.leaf
              : VENUE3D.pine,
      ),
    }),
    count,
  );
  const trunks =
    kind === 'palm' || kind === 'round'
      ? new T.InstancedMesh(
          new T.CylinderGeometry(0.4, 0.6, 1, 5),
          new T.MeshLambertMaterial({ color: far(VENUE3D.trunk) }),
          count,
        )
      : null;
  const m4 = new T.Matrix4();
  const clearOut = 13 + depth(Math.max(v.stands.front, v.stands.back, v.stands.turns)) + 12;
  for (let k = 0; k < count; k++) {
    const p = pos(t, r() * t.len, t.out * (o + Math.max(44, clearOut) + r() * 70));
    // A road course folds back on itself: no tree where the track comes round again.
    const clear = !t.road || Math.abs(toTrack(t, p.x, p.y).d) > o + RUNOFF + 6;
    const sc = clear ? 0.7 + r() * 0.9 : 0;
    const up = kind === 'palm' ? 11 : kind === 'round' ? 6 : kind === 'scrub' ? 1 : 5;
    m4.makeScale(sc, sc, sc);
    const ground = groundAt(t, p.x, p.y);
    m4.setPosition(p.x, up * sc + ground, -p.y);
    trees.setMatrixAt(k, m4);
    if (trunks) {
      m4.makeScale(sc, up * sc, sc);
      m4.setPosition(p.x, (up * sc) / 2 + ground, -p.y);
      trunks.setMatrixAt(k, m4);
    }
  }
  world.add(trees);
  if (trunks) world.add(trunks);
  if (v.skyline === 'fields') {
    // Sunflower fields: yellow patches out past the trees.
    for (let k = 0; k < 10; k++) {
      const an = r() * 6.28;
      const d = 360 + r() * 260;
      const f = new T.Mesh(
        new T.PlaneGeometry(90 + r() * 80, 50 + r() * 40),
        new T.MeshBasicMaterial({ color: far(VENUE3D.field), side: T.DoubleSide }),
      );
      f.rotation.x = -Math.PI / 2;
      f.rotation.z = r() * 3;
      f.position.set(box.cx + Math.cos(an) * d, 0.03, -(box.cy + Math.sin(an) * d));
      world.add(f);
    }
  }
  world.add(horizon(v, box, r, far));
  for (let k = 0; k < (v.time === 'night' ? 0 : 12); k++) {
    const an = r() * 6.28;
    const d = 700 + r() * 600;
    const m = new T.Mesh(
      new T.BoxGeometry(90 + r() * 120, 14, 40 + r() * 40),
      new T.MeshBasicMaterial({ color: far(K.cloud), fog: false }),
    );
    m.position.set(Math.cos(an) * d, 150 + r() * 80, Math.sin(an) * d);
    world.add(m);
  }
  return world;
}

/** What's on the horizon: a city, the Strip, mesas, mountains, ridges or hills. */
function horizon(
  v: Venue,
  box: { cx: number; cy: number; w: number; h: number },
  r: () => number,
  far: (c: string) => string,
): T.Group {
  const g = new T.Group();
  const reach = Math.max(box.w, box.h) / 2;
  const at = (an: number, d: number) =>
    new T.Vector3(box.cx + Math.cos(an) * d, 0, -(box.cy + Math.sin(an) * d));
  const night = v.time !== 'day';
  if (v.skyline === 'city' || v.skyline === 'neon') {
    // A cluster of towers off to one side.
    const side = 1.1;
    for (let k = 0; k < 34; k++) {
      const an = side + (r() - 0.5) * 0.7;
      const p = at(an, reach + 420 + r() * 220);
      const h = 30 + r() * r() * 170;
      const b = new T.Mesh(
        new T.BoxGeometry(18 + r() * 22, h, 18 + r() * 22),
        new T.MeshBasicMaterial({
          color: far(VENUE3D.city[k % VENUE3D.city.length] ?? VENUE3D.city[0]),
        }),
      );
      b.position.set(p.x, h / 2, p.z);
      g.add(b);
      if (night || v.skyline === 'neon') {
        const glow =
          v.skyline === 'neon'
            ? (VENUE3D.neon[k % VENUE3D.neon.length] ?? VENUE3D.window)
            : VENUE3D.window;
        const band = new T.Mesh(
          new T.BoxGeometry(20 + r() * 20, 2.5, 20 + r() * 20),
          new T.MeshBasicMaterial({ color: glow, fog: false }),
        );
        band.position.set(p.x, h * (0.4 + r() * 0.5), p.z);
        g.add(band);
      }
    }
  } else if (v.skyline === 'mesas') {
    for (let k = 0; k < 14; k++) {
      const p = at(r() * 6.28, reach + 500 + r() * 400);
      const h = 30 + r() * 60;
      const w = 60 + r() * 120;
      const m = new T.Mesh(
        new T.CylinderGeometry(w * 0.8, w, h, 7),
        new T.MeshBasicMaterial({ color: far(k % 2 ? VENUE3D.mesa : VENUE3D.mesaTop) }),
      );
      m.position.set(p.x, h / 2, p.z);
      g.add(m);
    }
  } else if (v.skyline === 'mountains' || v.skyline === 'ridges' || v.skyline === 'hills') {
    const big = v.skyline === 'mountains';
    const n = big ? 12 : 16;
    for (let k = 0; k < n; k++) {
      const p = at((k / n) * 6.28 + r() * 0.3, reach + (big ? 700 : 450) + r() * 300);
      const h = big ? 120 + r() * 120 : v.skyline === 'ridges' ? 60 + r() * 70 : 25 + r() * 35;
      const w = big ? 220 + r() * 160 : 200 + r() * 200;
      const m = new T.Mesh(
        big
          ? new T.ConeGeometry(1, 1, 7).translate(0, 0.5, 0)
          : new T.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        new T.MeshBasicMaterial({
          color: far(
            big ? VENUE3D.mountain : v.skyline === 'ridges' ? VENUE3D.ridge : VENUE3D.hill,
          ),
        }),
      );
      m.scale.set(w, h, w * 0.6);
      m.position.set(p.x, 0, p.z);
      m.rotation.y = r() * 3;
      g.add(m);
    }
  }
  return g;
}

function disposeTree(o: T.Object3D): void {
  o.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.geometry.dispose();
    const mats: T.Material[] = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (mat === bodyMat || mat === hullMat || mat === shadowMat || mat === brakeMat) continue;
      if ((mat instanceof T.MeshBasicMaterial || mat instanceof T.MeshPhongMaterial) && mat.map)
        mat.map.dispose();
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
  const hemi = new T.HemisphereLight(0xffffff, 0x6a7a6a, 0.95);
  scene.add(hemi);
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
  /** After Resume the race stays still until a thumb is back on the controls (or a drive key). */
  let held = false;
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
  let camPitch = 0;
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

  let puffTex: T.Texture | null = null;
  /** A soft round blot for smoke (a square sprite read as a rendering bug). */
  function puffTexture(): T.Texture {
    if (puffTex) return puffTex;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    puffTex = new T.CanvasTexture(cv);
    return puffTex;
  }

  function puff(at: T.Vector3, spark: boolean): void {
    let s = smoke.find((q) => q.life <= 0);
    if (!s) {
      if (smoke.length > 70) return;
      const sp = new T.Sprite(
        new T.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false }),
      );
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
    const entries = run.entries.map((e) => ({
      ...aiEntry(e.num, e.stars, e.car, run.level),
      ...(e.style ? { style: e.style } : {}),
      ...(e.balance !== undefined ? { balance: e.balance } : {}),
      ...(e.grip !== undefined ? { grip: e.grip } : {}),
    }));
    entries.splice(run.playerSlot, 0, {
      num: run.playerNum,
      skill: 0.985,
      pace: 1,
      ...(run.balance ? { balance: run.balance.miss } : {}),
    });
    race = createChaseRace({
      track: t,
      seed: run.seed,
      laps: run.laps,
      entries,
      playerSlot: run.playerSlot,
      cautions: run.cautions,
      ...(run.level === 'legend' && !run.bot ? { outAt: CHASE.outAt } : {}),
      hurt: CHASE.hurt[run.level],
      ...(run.car ? { car: run.car } : {}),
      ...(run.setup ? { setup: run.setup } : {}),
    });
    bot = !!run.bot;
    if (world) {
      scene.remove(world);
      disposeTree(world);
    }
    const venue = venueFor(run.track);
    world = buildWorld(t, venue);
    const sky = VENUE3D[venue.time];
    scene.background = new T.Color(sky.sky);
    scene.fog = new T.Fog(sky.haze, 260, 1500);
    hemi.intensity = 0.95 * Math.max(sky.light, 0.7);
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
      const o = carObject(
        looks[i] ?? { primary: K.wall, secondary: K.ink, num: c.num },
        run.body ?? 'stock',
        i % 3,
      );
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
    camPitch = 0;
    overAt = -1;
    frames = frameTime = slowFrames = 0;
    acc = 0;
    msg = { text: '', until: 0, color: color.ink };
    lessons = run.lessons && !bot ? createLessons() : null;
    tuning = run.balance ?? null;
    radio = { text: '', until: 0 };
  }
  /** Your setup (Legend career) and the crew's last radio call. */
  let tuning: ChaseRun['balance'] | null = null;
  let radio = { text: '', until: 0 };
  /** The Tighter and Looser buttons under a caution. */
  const adjustBoxes = () => {
    const w = 96;
    const y = H * 0.36 + 44;
    return {
      tighter: { x: W / 2 - 80 - w, y, w, h: 44 },
      looser: { x: W / 2 + 80, y, w, h: 44 },
    };
  };
  const inBox = (l: { x: number; y: number }, b: { x: number; y: number; w: number; h: number }) =>
    l.x >= b.x && l.x <= b.x + b.w && l.y >= b.y && l.y <= b.y + b.h;
  function adjust(by: 1 | -1): void {
    if (race && tuning) adjustSetup(race, by);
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
        // Keys: full lock in about a sixth of a second, back to center faster (Dec 16: it lagged).
        const rate = (kd ? 6 : 12) * DT;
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
    if (lessons && input)
      updateLessons(
        lessons,
        {
          green: r.green,
          speed: p.v,
          gas: input.gas,
          brake: input.brake,
          steer: input.steer,
          draft: p.draft,
        },
        DT,
      );
    if (p.lap > lapWas && !r.over) handlers?.lap?.(r, viewStats());
    for (const e of r.events) {
      // You feel a rub you can't see (Dec 16, the playtest critic).
      if (
        (e.type === 'rub' || e.type === 'hit') &&
        (e.a === p.i || e.b === p.i) &&
        r.time - rubAt > 0.4
      ) {
        rubAt = r.time;
        opts.audio.event({ type: 'contact', otherId: -1, kind: e.type === 'hit' ? 'bump' : 'rub' });
      }
      if (e.type === 'feel' && tuning && !bot)
        radio = { text: radioCall(e.feel, tuning.read), until: performance.now() + 6000 };
      if (e.type === 'green') say('Green', 1.4, color.clear);
      else if (e.type === 'caution') say('Caution', 2.6, color.caution);
      else if (e.type === 'out') say('Too much damage: out', 3, color.caution);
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
  let rubAt = -1;
  let lessons: Lessons | null = null;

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
  /** Text cut with an ellipsis to fit `w` pixels in the current font. */
  function fit(txt: string, w: number): string {
    if (ctx.measureText(txt).width <= w) return txt;
    let t = txt;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > w) t = t.slice(0, -1);
    return `${t}…`;
  }
  /**
   * A car's number plate for the running order, the same in every series (Nolan): the
   * number in the car's second color on its body color, or white or black where that
   * color wouldn't read, with an ink outline when the number is light.
   */
  function numberPlate(num: string, lk: ChaseLook | undefined, x: number, y: number): void {
    const w = 26;
    const h = 15;
    rr(x, y, w, h, 3);
    ctx.fillStyle = lk?.primary ?? K.wall;
    ctx.fill();
    ctx.strokeStyle = color.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = `16px ${font.display}`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(num).width;
    ctx.save();
    ctx.translate(x + w / 2, y + h - 2.5);
    if (tw > w - 5) ctx.scale((w - 5) / tw, 1);
    const body = lk?.primary ?? K.wall;
    let ink = lk?.secondary ?? K.ink;
    if (contrast(ink, body) < 3)
      ink = contrast(K.roundel, body) >= contrast(K.ink, body) ? K.roundel : K.ink;
    if (contrast(ink, K.ink) >= 4.5) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = color.outline;
      ctx.strokeText(num, 0, 0);
    }
    ctx.fillStyle = ink;
    ctx.fillText(num, 0, 0);
    ctx.restore();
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
    // Position and lap. The board is wide enough for a driver's name and a gap.
    const BW = 214;
    panel(L, Tp, BW, 56);
    big(`P${p.place}`, L + 10, Tp + 43, 46, color.flag);
    big(`/${r.n}`, L + 14 + ctx.measureText(`P${p.place}`).width, Tp + 43, 22, color.inkMuted);
    label('LAP', L + BW - 10, Tp + 20, color.inkMuted, 10, 'right');
    big(`${Math.min(r.laps, p.lap + 1)}/${r.laps}`, L + BW - 10, Tp + 44, 26, color.ink, 'right');
    // Running order: the leader and the cars around you.
    const ord = r.order;
    const me = ord.indexOf(p);
    let rows = [0];
    const from = Math.max(1, Math.min(ord.length - 4, me - 1));
    for (let k = from; k < from + 4 && k < ord.length; k++) rows.push(k);
    if (me === 0) rows = [0, 1, 2, 3, 4].filter((k) => k < ord.length);
    panel(L, Tp + 62, BW, rows.length * 17 + 10);
    rows.forEach((k, row) => {
      const c = ord[k];
      if (!c) return;
      const y = Tp + 62 + 19 + row * 17;
      const mine = c === p;
      const lk = looks[c.i];
      big(String(k + 1), L + 26, y, 18, mine ? color.flag : color.inkMuted, 'right');
      numberPlate(lk?.num ?? c.num, lk, L + 31, y - 13);
      // The driver's name, cut to fit before the gap column.
      ctx.font = `18px ${font.display}`;
      big(
        fit(lk?.driver || (mine ? 'You' : `#${lk?.num ?? c.num}`), BW - 62 - 50),
        L + 62,
        y,
        18,
        mine ? color.flag : color.ink,
      );
      if (!mine) {
        const gap = (c.prog - p.prog) / Math.max(p.v, 12);
        big(`${gap > 0 ? '+' : ''}${gap.toFixed(1)}`, L + BW - 10, y, 18, color.inkMuted, 'right');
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
    // In the draft: say so over the chip, so you know a run is building (Dec 16, the playtest critic).
    if (p.draft > 0.25 && r.green) label('DRAFT', sx, Bt - 36, color.draft, 10, 'center');
    // A car beside you that the camera can't show: a chevron on that side (Dec 16, the playtest critic).
    const hx = Math.cos(p.h);
    const hy = Math.sin(p.h);
    let left = 0;
    let right = 0;
    for (const c of r.cars) {
      if (c === p) continue;
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const along = dx * hx + dy * hy;
      const side = -dx * hy + dy * hx;
      if (along > -CHASE.carLength * 1.3 && along < CHASE.carLength * 0.9 && Math.abs(side) < 5.2) {
        const near = 1 - Math.max(0, Math.abs(side) - 2) / 3.2;
        if (side > 0) left = Math.max(left, near);
        else right = Math.max(right, near);
      }
    }
    const chevron = (x: number, dir: number, k: number) => {
      const y = H * 0.48;
      ctx.globalAlpha = 0.45 + 0.55 * k;
      ctx.beginPath();
      ctx.moveTo(x, y - 22);
      ctx.lineTo(x + dir * 18, y);
      ctx.lineTo(x, y + 22);
      ctx.lineTo(x + dir * 8, y);
      ctx.closePath();
      ctx.fillStyle = k > 0.75 ? color.danger : color.flag;
      ctx.fill();
      ctx.strokeStyle = color.outline;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    if (left > 0) chevron(L + 22, -1, left);
    if (right > 0) chevron(Rt - 22, 1, right);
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
    const lesson = lessons && !held ? lessonTip(lessons, r.green) : null;
    if (lesson) {
      // The lesson's tip, top middle under the callouts, until you've done it.
      ctx.font = `13px ${font.body}`;
      const w = Math.min(
        W - safe.l - safe.r - 360,
        Math.max(240, ctx.measureText(lesson.text).width + 28),
      );
      const y = r.green ? Tp + 50 : H * 0.36 + 34;
      panel(W / 2 - w / 2, y, w, 62);
      if (lesson.count)
        label(lesson.count.toUpperCase(), W / 2, y + 15, color.inkMuted, 9, 'center');
      big(lesson.title, W / 2, y + 36, 22, color.flag, 'center');
      ctx.font = `13px ${font.body}`;
      ctx.fillStyle = color.ink;
      ctx.textAlign = 'center';
      ctx.fillText(lesson.text, W / 2, y + 54, w - 16);
      ctx.textAlign = 'left';
    }
    if (tuning && !bot && canAdjust(r)) {
      // Under the yellow: one change, a round or two either way.
      const b = adjustBoxes();
      const pw = b.looser.x + b.looser.w - b.tighter.x + 16;
      panel(W / 2 - pw / 2, b.tighter.y - 8, pw, 60);
      label(
        `SETUP ${settingText(tuning.setting + r.adjusted)}`,
        W / 2,
        b.tighter.y + 16,
        color.flag,
        12,
        'center',
      );
      const left = CHASE_ADJUST - Math.abs(r.cautionAdjust);
      label(
        r.cautionAdjust === 0 ? `CHANGE UP TO ${CHASE_ADJUST}` : left > 0 ? `${left} MORE` : 'SET',
        W / 2,
        b.tighter.y + 34,
        color.ink,
        10,
        'center',
      );
      for (const [box, word, by] of [
        [b.tighter, 'TIGHTER', -1],
        [b.looser, 'LOOSER', 1],
      ] as const) {
        const on = Math.abs(r.cautionAdjust + by) <= CHASE_ADJUST;
        rr(box.x, box.y, box.w, box.h, 10);
        ctx.fillStyle = on ? K.pad : color.glass;
        ctx.fill();
        ctx.strokeStyle = on ? color.flag : color.outline;
        ctx.lineWidth = 2;
        ctx.stroke();
        label(word, box.x + box.w / 2, box.y + 27, on ? color.ink : color.inkMuted, 12, 'center');
      }
    }
    if (tuning && !bot && r.green && performance.now() < radio.until) {
      // The crew's read of the car, top middle under the callouts.
      ctx.font = `14px ${font.body}`;
      const w = Math.max(220, ctx.measureText(radio.text).width + 32);
      const y = Tp + 50;
      panel(W / 2 - w / 2, y, w, 44);
      label('CREW', W / 2, y + 15, color.inkMuted, 9, 'center');
      ctx.font = `14px ${font.body}`;
      ctx.fillStyle = color.ink;
      ctx.textAlign = 'center';
      ctx.fillText(radio.text, W / 2, y + 34, w - 16);
      ctx.textAlign = 'left';
    }
    if (!r.green) {
      const n = Math.ceil(r.greenAt - r.time);
      if (r.stats.cautions) label('RESTART', W / 2, H * 0.36 - 58, color.flag, 12, 'center');
      big(String(n), W / 2, H * 0.36, 72, color.flag, 'center');
      if (!bot) label('HOLD GAS FOR THE GREEN', W / 2, H * 0.36 + 20, color.ink, 11, 'center');
    } else if (held) {
      label('TOUCH THE CONTROLS TO GO', W / 2, H * 0.36, color.ink, 12, 'center');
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
    if (!paused && !held) {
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
    const alpha = paused || held ? 1 : acc / DT;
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
        const lit = o.getObjectByName(BRAKE_LIGHTS);
        if (lit) lit.visible = c.brake > 0.15;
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
      // Soft round puffs that thin out near the camera, so smoke never covers your car.
      const close = Math.min(1, Math.max(0, (s.sp.position.distanceTo(cam.position) - 4) / 8));
      const sz = s.spark ? 0.35 : (1.2 + (1 - a) * 3.5) * (0.5 + 0.5 * close);
      s.sp.scale.set(sz, sz, 1);
      s.sp.material.opacity = s.spark ? a : a * 0.5 * close;
    }
    const at = mine as Pose | null;
    if (at) {
      // The camera sits behind and above, a beat late on the car's turns so you see it rotate.
      let d = mineH - camH;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      camH += d * Math.min(1, dt * 6.5);
      const Fc = at.dir(camH);
      if (t.hill) {
        // On the hills the camera takes only part of the grade, and late, so a climb rises
        // up in front of you and the road falls away over a crest.
        camPitch += (HILL_CAM * slopeAt(t.hill, p.s) - camPitch) * Math.min(1, dt * 2.5);
        Fc.y = 0;
        Fc.normalize();
        Fc.y = camPitch;
        Fc.normalize();
      }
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
    keys.clear();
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
    // Hands are off the controls after the pause card: wait for them, or the car coasts into the wall.
    held = paused && !bot && !!race?.green && !race.over;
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
    if (race && tuning && !bot && canAdjust(race)) {
      const b = adjustBoxes();
      if (inBox(l, b.tighter) || inBox(l, b.looser)) {
        adjust(inBox(l, b.tighter) ? -1 : 1);
        e.preventDefault();
        return;
      }
    }
    try {
      hud.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety; the race drives without it.
    }
    held = false;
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
    // T and L: tighter and looser under a caution.
    if ((e.code === 'KeyT' || e.code === 'KeyL') && race && tuning && canAdjust(race)) {
      adjust(e.code === 'KeyT' ? -1 : 1);
      return;
    }
    held = false;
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
      held = false;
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
