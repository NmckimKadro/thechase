/**
 * Chase camera for the free steering test. The same 3D projection as the
 * game's renderer (src/render/renderer.ts), cut down: road, walls, cars and a
 * minimap. Cars are drawn turned by their heading and slide, so a loose car
 * looks loose. Reads the race, never writes to it.
 */
import { drawBackdrop, drawProp, sceneFor } from '../render/scenery';
import { drawCar, type CarBody, type Livery } from '../render/cars';
import { aiColor, PLAYER_COLOR, SCENE, shade } from '../render/palette';
import { at } from '../render/world';
import { alongside, CAR_LENGTH, CAR_WIDTH, type SCar, type SteerRace } from './model';

const CAM = { back: 40, height: 17, horizon: 0.32 };
const NEAR = 0.8;
const WALL_HEIGHT = 3.4;
/** Infield props every this many road segments, drawn until they'd loom too big. */
const PROP_EVERY = 9;
const PROP_MAX_SCALE = 2.2;

const wrapAngle = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export interface SteerView {
  draw(
    race: SteerRace,
    prev: { s: Float64Array; lat: Float64Array },
    alpha: number,
    dt: number,
  ): void;
}

/** How a car is painted: the game passes its roster's sponsors, numbers and body. */
export interface CarLook {
  livery: Livery;
  num: string;
  body?: CarBody;
}

export function createSteerView(
  canvas: HTMLCanvasElement,
  look?: (c: SCar) => CarLook | undefined,
): SteerView {
  const ctxOrNull = canvas.getContext('2d', { alpha: false });
  if (!ctxOrNull) throw new Error('2D canvas not available');
  const ctx = ctxOrNull;
  let W = 0;
  let H = 0;
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  let camX = 0;
  let zoom = 1;
  let camYaw = 0;
  /** Camera pull: it falls back as you gain speed and closes in under braking. */
  let lag = 0;
  let vWas = 0;
  let shake = 0;
  const dmgWas = new Map<number, number>();
  /** Tire smoke and sparks, in track space. */
  interface Bit {
    s: number;
    lat: number;
    h: number;
    vs: number;
    vl: number;
    vh: number;
    age: number;
    life: number;
    spark: boolean;
  }
  let bits: Bit[] = [];
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let mapPath: Path2D | null = null;
  let mapFor: SteerRace | null = null;

  const livery = (c: SCar): Livery => {
    const l = look?.(c);
    if (l) return l.livery;
    if (c.isPlayer) return { primary: PLAYER_COLOR, secondary: SCENE.roofNumber, mark: 'chevron' };
    const primary = aiColor(c.id);
    return { primary, secondary: shade(primary, 0.5), mark: 'stripe' };
  };

  function draw(
    race: SteerRace,
    prev: { s: Float64Array; lat: Float64Array },
    alpha: number,
    dt: number,
  ) {
    if (!W || !H) return;
    const Wd = race.world;
    const track = race.track;
    const fdt = Math.min(0.05, dt);
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    const sOf = (c: SCar) => lerp(prev.s[c.id] ?? c.s, c.s);
    const latOf = (c: SCar) => lerp(prev.lat[c.id] ?? c.lat, c.lat);
    const P = race.player;
    const pS = sOf(P);
    const pLat = latOf(P);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The view widens as the speed builds: the track rushes at you.
    const fast = Math.max(0, Math.min(1, P.v / Math.max(1, race.feel.top)));
    zoom += (1 - 0.12 * fast * fast - zoom) * Math.min(1, fdt * 3);
    const F = Math.min(W / 2, H * 0.9) * zoom;
    const FY = Math.min(H * 0.9, (F / zoom) * 1.7) * zoom;
    const HY = H * CAM.horizon;
    camX += (pLat * 0.9 - camX) * Math.min(1, fdt * 6);
    // The camera turns a little with the car, so you see it point where it's going.
    // Only a little, and only at speed: in a spin or stopped sideways the
    // camera stays pointed down the track so the car never leaves the shot.
    const yawWant = Math.max(-0.12, Math.min(0.12, P.th * 0.35)) * Math.min(1, P.v / 40);
    camYaw += (yawWant - camYaw) * Math.min(1, fdt * 4);

    // Speed you can feel: the camera lags a gain in speed and closes in on a
    // lift, and a knock shakes it.
    if (fdt > 0) {
      const accel = (P.v - vWas) / fdt;
      lag += (Math.max(-7, Math.min(5, accel * 0.12)) - lag) * Math.min(1, fdt * 2.5);
    }
    vWas = P.v;
    const back = CAM.back + lag;
    // Smoke and sparks from what each car is doing.
    for (const c of race.cars) {
      const was = dmgWas.get(c.id) ?? c.damage;
      dmgWas.set(c.id, c.damage);
      const hit = c.damage - was;
      const sliding = c.rearSlide > 0.3 || c.frontSlide > 1.2 || c.spin > 0;
      const d = c.s - pS;
      const near = Math.abs(d - track.length * Math.round(d / track.length)) < 260;
      if (!near) continue;
      if (sliding && bits.length < 220 && (race.tick + c.id) % 2 === 0) {
        for (const side of [-1, 1])
          bits.push({
            s: c.s - 5,
            lat: c.lat + side * 2.6,
            h: 0.6,
            vs: c.v * 0.55,
            vl: c.v * Math.sin(c.th) * 0.5,
            vh: 2.5,
            age: 0,
            life: 0.9,
            spark: false,
          });
      }
      if (hit > 0.5) {
        const atWall = c.lat > race.edge - 5;
        for (let i = 0; i < 6; i++)
          bits.push({
            s: c.s + (i % 5) - 2,
            lat: atWall ? race.edge - 0.5 : c.lat,
            h: 1 + (i % 3),
            vs: c.v * (0.6 + (i % 4) * 0.1),
            vl: (i % 2 ? -1 : 1) * (4 + (i % 3) * 3),
            vh: 6 + (i % 4) * 3,
            age: 0,
            life: 0.32,
            spark: true,
          });
        if (c.isPlayer) shake = Math.min(1, shake + hit / 12);
      }
    }
    for (const b of bits) {
      b.age += fdt;
      b.s += b.vs * fdt;
      b.lat += b.vl * fdt;
      b.h = Math.max(0, b.h + b.vh * fdt);
      b.vh -= (b.spark ? 30 : 0) * fdt;
      b.vs *= 1 - Math.min(1, fdt * 2);
    }
    bits = bits.filter((b) => b.age < b.life);
    shake = Math.max(0, shake - fdt * 2.5);
    const jolt = shake * Math.sin(performance.now() / 22) * 1.2;

    const pp = at(Wd, pS);
    let camS = pS - back;
    let cp = at(Wd, camS);
    for (let i = 0; i < 4; i++) {
      const g = Math.hypot(pp.x - cp.x, pp.y - cp.y);
      if (Math.abs(back - g) < 0.05) break;
      camS -= back - g;
      cp = at(Wd, camS);
    }
    const camPX = cp.x + Math.sin(cp.h) * camX;
    const camPY = cp.y - Math.cos(cp.h) * camX;
    const aimX = pp.x + Math.sin(pp.h) * camX;
    const aimY = pp.y - Math.cos(pp.h) * camX;
    const camH = cp.h + wrapAngle(Math.atan2(aimY - camPY, aimX - camPX) - cp.h) - camYaw;
    const fx = Math.cos(camH);
    const fy = Math.sin(camH);

    type C3 = [number, number, number];
    const toCam = (s: number, o: number, h: number): C3 => {
      const q = at(Wd, s);
      const wx = q.x + Math.sin(q.h) * o - camPX;
      const wy = q.y - Math.cos(q.h) * o - camPY;
      return [wx * fy - wy * fx, wx * fx + wy * fy, h];
    };
    const project = (p: C3) => {
      const sc = 0.9 / p[1];
      return {
        X: W / 2 + (p[0] + jolt) * sc * F,
        Y: HY + (CAM.height - p[2] + jolt * 0.4) * sc * FY,
        s: sc,
      };
    };
    const clipped: C3[] = [];
    const face = (pts: C3[], col: string) => {
      clipped.length = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (!a || !b) continue;
        const ain = a[1] >= NEAR;
        const bin = b[1] >= NEAR;
        if (ain) clipped.push(a);
        if (ain !== bin) {
          const t = (NEAR - a[1]) / (b[1] - a[1]);
          clipped.push([a[0] + (b[0] - a[0]) * t, NEAR, a[2] + (b[2] - a[2]) * t]);
        }
      }
      if (clipped.length < 3) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      clipped.forEach((c, i) => {
        const p = project(c);
        if (i) ctx.lineTo(p.X, p.Y);
        else ctx.moveTo(p.X, p.Y);
      });
      ctx.closePath();
      ctx.fill();
    };

    const scene = sceneFor(track);
    const sky = scene.sky;
    const g = ctx.createLinearGradient(0, -H * 0.3, 0, HY);
    g.addColorStop(0, sky.top);
    g.addColorStop(0.6, sky.mid);
    g.addColorStop(1, sky.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, HY + 1);
    drawBackdrop(ctx, scene, W, HY, -camH * 300, dpr);
    ctx.fillStyle = scene.grass;
    ctx.fillRect(0, HY, W, H);

    const E = race.edge;
    let kTop = 1e-6;
    for (const kk of Wd.k) kTop = Math.max(kTop, kk);
    // Infield grass reaches to the middle of the turns, less a margin.
    const mow = Math.max(30, Math.min(120, 1 / kTop - E - 20));
    const seg = track.length / Math.max(60, Math.round(track.length / 5));
    const drawSegs = Math.min(Math.round(600 / seg), Math.round((track.length / seg) * 0.62));
    const k0 = Math.floor((camS - 6) / seg);
    const segs: { k: number; z: number }[] = [];
    for (let j = 0; j < drawSegs; j++) {
      const k = k0 + j;
      const z = toCam((k + 0.5) * seg, 0, 0)[1];
      if (z > -E - 60) segs.push({ k, z });
    }
    segs.sort((p, q) => q.z - p.z);
    const nSeg = Math.round(track.length / seg);
    const lineK = Math.floor(track.startLine / seg);
    for (const { k } of segs) {
      const s1 = k * seg;
      const s2 = s1 + seg;
      const alt = (k >> 1) & 1;
      const band = (o1: number, o2: number, col: string) =>
        face([toCam(s1, o1, 0), toCam(s1, o2, 0), toCam(s2, o2, 0), toCam(s2, o1, 0)], col);
      const turn = Math.min(1, at(Wd, s1 + seg / 2).k / kTop);
      // Outside the wall: a walkway, then grandstands along the straights
      // (tiers of crowd in chunky blocks) and a mowed bank around the turns.
      band(E + 0.3, E + 9, SCENE.concourse);
      if (turn < 0.12) {
        // Near the camera each seat block reads; far away the tiers are bands.
        const near = toCam(s1, E + 9, 0)[1] < 170;
        const tiers = near ? 8 : 4;
        const cuts = near ? 2 : 1;
        const depth = 24 / tiers;
        const rise = 17 / tiers;
        for (let t = 0; t < tiers; t++)
          for (let c = 0; c < cuts; c++) {
            const a = s1 + (seg * c) / cuts;
            const b = s1 + (seg * (c + 1)) / cuts;
            const o1 = E + 9 + t * depth;
            const h1 = 2 + t * rise;
            // A block of seats: a fan's shirt, or an empty seat, picked from where it is.
            const n = ((k * 2 + c) * 2654435761 + t * 40503) >>> 0;
            const col =
              near && (n >>> 8) % 5 < 2
                ? SCENE.crowd[(n >>> 16) % SCENE.crowd.length]
                : SCENE.standSeat[(n >>> 12) % SCENE.standSeat.length];
            face(
              [
                toCam(a, o1, h1),
                toCam(b, o1, h1),
                toCam(b, o1 + depth, h1 + rise),
                toCam(a, o1 + depth, h1 + rise),
              ],
              col ?? SCENE.standRiser,
            );
          }
        face(
          [toCam(s1, E + 9, 0), toCam(s2, E + 9, 0), toCam(s2, E + 9, 2), toCam(s1, E + 9, 2)],
          SCENE.standRiser,
        );
        face(
          [
            toCam(s1, E + 33, 19),
            toCam(s2, E + 33, 19),
            toCam(s2, E + 33, 21),
            toCam(s1, E + 33, 21),
          ],
          SCENE.standRoof,
        );
      } else if (alt) band(E + 9, E + 60, scene.grassAlt);
      if (alt) band(-E - 7.4 - mow, -E - 7.4, scene.grassAlt);
      band(-E - 7.6, -E - 7, SCENE.wallLine);
      band(-E - 7, -E, alt ? SCENE.apronAlt : SCENE.apron);
      band(-E, E + 0.3, alt ? scene.asphaltAlt : scene.asphalt);
      // The rubbered-in groove: darker where the cars run, low through the
      // turns and up off them. No lanes on the track, only the groove.
      const gc = (-0.42 * turn + 0.3 * (1 - turn)) * E;
      const gw = E * (0.32 - 0.06 * turn);
      band(gc - gw, gc + gw, SCENE.groove);
      band(gc - gw * 0.45, gc + gw * 0.45, SCENE.groove);
      // A tar seam across the track every few segments: something to rush past.
      if (k % 6 === 0)
        face(
          [toCam(s1, -E, 0), toCam(s1, E, 0), toCam(s1 + 0.7, E, 0), toCam(s1 + 0.7, -E, 0)],
          SCENE.seam,
        );
      band(-E - 0.3, -E + 0.4, SCENE.apronLine);
      band(E - 0.5, E + 0.1, SCENE.wallLine);
      if (((k % nSeg) + nSeg) % nSeg === lineK) {
        const checks = Math.round(E);
        const w = (2 * E) / checks;
        const sm = s1 + seg / 2;
        for (let c = 0; c < checks; c++)
          for (let r = 0; r < 2; r++) {
            const o1 = -E + c * w;
            const a = r ? sm : s1;
            const b = r ? s2 : sm;
            face(
              [toCam(a, o1, 0), toCam(a, o1 + w, 0), toCam(b, o1 + w, 0), toCam(b, o1, 0)],
              (c + r) & 1 ? SCENE.checkerDark : SCENE.checkerLight,
            );
          }
      }
      const o = E + 0.3;
      face(
        [toCam(s1, o, 0), toCam(s2, o, 0), toCam(s2, o, WALL_HEIGHT), toCam(s1, o, WALL_HEIGHT)],
        alt ? SCENE.wallAlt : SCENE.wall,
      );
      face(
        [
          toCam(s1, o, WALL_HEIGHT),
          toCam(s2, o, WALL_HEIGHT),
          toCam(s2, o, WALL_HEIGHT + 6),
          toCam(s1, o, WALL_HEIGHT + 6),
        ],
        SCENE.fence,
      );
      // The wall's painted cap, in red and white blocks.
      face(
        [
          toCam(s1, o, WALL_HEIGHT - 0.8),
          toCam(s2, o, WALL_HEIGHT - 0.8),
          toCam(s2, o, WALL_HEIGHT),
          toCam(s1, o, WALL_HEIGHT),
        ],
        (k >> 1) & 1 ? SCENE.wallCap : SCENE.wallLine,
      );
      // The barrier's dark foot, fence posts, and props on the infield grass.
      face(
        [toCam(s1, o, 0), toCam(s2, o, 0), toCam(s2, o, 0.7), toCam(s1, o, 0.7)],
        SCENE.wallFoot,
      );
      if (k % 4 === 0) {
        const p = toCam(s1, o, WALL_HEIGHT);
        if (p[1] > NEAR) {
          const a = project(p);
          const t = project([p[0], p[1], WALL_HEIGHT + 6]);
          ctx.fillStyle = SCENE.fencePost;
          const pw = Math.max(1, a.s * F * 0.3);
          ctx.fillRect(a.X - pw / 2, t.Y, pw, a.Y - t.Y);
        }
      }
      if (k % PROP_EVERY === 0 && scene.infield.length) {
        const idx = Math.floor(k / PROP_EVERY);
        const n = scene.infield.length;
        const prop = scene.infield[((idx % n) + n) % n];
        const po = -E - 7 - Math.min(22 + (Math.abs(idx * 7) % 5) * 6, mow - 6);
        const p = toCam(s1, po, 0);
        if (prop && p[1] > NEAR) {
          const a = project(p);
          if (a.s * F <= PROP_MAX_SCALE)
            drawProp(ctx, scene, prop, a.X, a.Y, a.s * F, a.s * FY, Math.abs(idx));
        }
      }
    }

    // Cars, far to near, each turned by its heading and slide.
    const L = track.length;
    const visible = race.cars
      .map((c) => {
        const d = sOf(c) - pS;
        return { c, s: pS + d - L * Math.round(d / L), lat: latOf(c) };
      })
      .filter((v) => v.c.isPlayer || v.s > camS + 22)
      .map((v) => ({ ...v, z: toCam(v.s, v.lat, 0)[1] }))
      .sort((p, q) => q.z - p.z);
    for (const v of visible) {
      const c = v.c;
      const yaw = c.th - c.slip;
      const cs = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const P3 = (s: number, lat: number, h: number) => {
        const dx = s - v.s;
        const dy = lat - v.lat;
        const p = toCam(v.s + dx * cs - dy * sn, v.lat + dx * sn + dy * cs, h);
        if (p[1] < 1) return null;
        return project(p);
      };
      // Cars behind you fade out as they come up under the camera, so they
      // don't loom over the controls; the spotter marks them instead.
      if (!c.isPlayer && v.s < pS - 1)
        ctx.globalAlpha = 0.4 * Math.max(0, Math.min(1, (v.s - pS + 9) / 8));
      // Body roll: the car leans away from the turn, more the harder it corners.
      const base = P3(v.s - CAR_LENGTH / 2, v.lat, 0);
      const roll = Math.max(-0.09, Math.min(0.09, (c.ay / Math.max(1, race.grip)) * 0.07));
      if (base && !reduced) {
        ctx.save();
        ctx.translate(base.X, base.Y);
        ctx.rotate(roll);
        ctx.translate(-base.X, -base.Y);
      }
      const l = look?.(c);
      drawCar(
        ctx,
        {
          s: v.s,
          lat: v.lat,
          livery: livery(c),
          num: l?.num ?? c.num,
          damage: c.damage,
          ...(l?.body ? { body: l.body } : {}),
        },
        P3,
      );
      if (base && !reduced) ctx.restore();
      if (c.input.brake > 0.2 && c.spin === 0) {
        // Brake lights: a red glow at each rear corner.
        ctx.fillStyle = SCENE.taillight;
        for (const side of [-1, 1]) {
          const q = P3(v.s - CAR_LENGTH / 2 - 0.2, v.lat + side * CAR_WIDTH * 0.32, 2.3);
          if (!q) continue;
          const r = Math.max(1.5, q.s * F * 0.9);
          ctx.fillRect(q.X - r, q.Y - r * 0.5, r * 2, r);
        }
      }
      ctx.globalAlpha = 1;
    }
    for (const b of bits) {
      const c3 = toCam(b.s, b.lat, b.h);
      if (c3[1] < NEAR + 1) continue;
      const q = project(c3);
      const t = b.age / b.life;
      if (b.spark) {
        ctx.fillStyle = SCENE.spark;
        ctx.globalAlpha = 1 - t;
        const r = Math.max(0.8, Math.min(2.2, q.s * F * 0.25));
        ctx.fillRect(q.X - r, q.Y - r, r * 2, r * 2);
      } else {
        ctx.fillStyle = SCENE.smoke;
        const r = Math.min(W * 0.035, q.s * F * (0.8 + t * 2));
        ctx.globalAlpha = 0.28 * (1 - t);
        ctx.beginPath();
        ctx.arc(q.X, q.Y, r, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Spotter marks beside your car: a car overlapping on that side.
    const spot = alongside(race, race.player);
    if (spot.low || spot.high) {
      ctx.fillStyle = `rgb(${SCENE.spotterArrowSafe})`;
      ctx.strokeStyle = SCENE.mapOutline;
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        if (side < 0 ? !spot.low : !spot.high) continue;
        const pc = toCam(pS, pLat + side * (CAR_WIDTH / 2 + 2.5), 1.5);
        if (pc[1] < 1) continue;
        const { X: x, Y: py } = project(pc);
        ctx.beginPath();
        ctx.moveTo(x + side * 16, py);
        ctx.lineTo(x, py - 14);
        ctx.lineTo(x, py + 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    const hz = ctx.createLinearGradient(0, HY, 0, HY + H * 0.1);
    hz.addColorStop(0, `rgba(${sky.haze},.38)`);
    hz.addColorStop(1, `rgba(${sky.haze},0)`);
    ctx.fillStyle = hz;
    ctx.fillRect(0, HY, W, H * 0.1);

    // Minimap, top right.
    if (!mapPath || mapFor !== race) {
      mapFor = race;
      mapPath = new Path2D();
      for (let s = 0; s <= L; s += 2) {
        const q = at(Wd, s);
        if (s) mapPath.lineTo(q.x, -q.y);
        else mapPath.moveTo(q.x, -q.y);
      }
      mapPath.closePath();
    }
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let s = 0; s < L; s += 8) {
      const q = at(Wd, s);
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      y0 = Math.min(y0, -q.y);
      y1 = Math.max(y1, -q.y);
    }
    const mw = x1 - x0 + 40;
    const mh = y1 - y0 + 40;
    const ms = Math.min(130 / mw, 70 / mh);
    ctx.save();
    ctx.translate(W - 16 - (mw * ms) / 2, 14 + (mh * ms) / 2);
    ctx.fillStyle = SCENE.mapBack;
    ctx.fillRect((-mw * ms) / 2 - 6, (-mh * ms) / 2 - 6, mw * ms + 12, mh * ms + 12);
    ctx.scale(ms, ms);
    ctx.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    ctx.strokeStyle = SCENE.mapTrack;
    ctx.lineWidth = 4 / ms;
    ctx.stroke(mapPath);
    for (const c of [...race.cars].sort((a) => (a.isPlayer ? 1 : -1))) {
      const q = at(Wd, sOf(c));
      const o = latOf(c);
      const mx = q.x + Math.sin(q.h) * o;
      const my = -(q.y - Math.cos(q.h) * o);
      ctx.fillStyle = c.isPlayer ? SCENE.mapPlayer : livery(c).primary;
      ctx.beginPath();
      // Dots sized in screen pixels, whatever the track's size.
      ctx.arc(mx, my, (c.isPlayer ? 4.5 : 3.2) / ms, 0, 2 * Math.PI);
      ctx.fill();
      if (c.isPlayer) {
        ctx.strokeStyle = SCENE.mapOutline;
        ctx.lineWidth = 1.5 / ms;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  return { draw };
}
