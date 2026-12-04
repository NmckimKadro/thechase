/**
 * Pseudo-3D chase-cam renderer, ported from prototype/index.html.
 *
 * Reads sim state and never writes to it. Camera smoothing (lane follow, roll,
 * zoom on boost) is render-only state kept here.
 */
import {
  laneOffset,
  playerCar,
  pos,
  spotter,
  tuning,
  type Car,
  type RaceState,
  type Track,
} from '../sim';
import { font } from '../ui/tokens';
import { aiColor, PLAYER_COLOR, SCENE, shade } from './palette';

const SEGMENTS = 200;
const DRAW_DISTANCE = 120;

/**
 * Chase camera presets: distance behind the player's car, height, and where the
 * horizon sits (fraction of screen height). "close" is the prototype's camera;
 * Phase 1 pulls it back so more of the pack is on screen.
 */
export const CAMERAS = {
  close: { back: 24, height: 10, horizon: 0.36 },
  mid: { back: 34, height: 15, horizon: 0.33 },
  far: { back: 46, height: 21, horizon: 0.3 },
} as const;
export type CameraName = keyof typeof CAMERAS;
export const DEFAULT_CAMERA: CameraName = 'far';
const CURVE = 0.25;
const WALL_HEIGHT = 3.4;
const NEAR = 0.8;

export interface Frame {
  race: RaceState;
  /** Each car's `s` and `lane` at the previous tick, by car index, for interpolation. */
  prevS: Float64Array;
  prevLane: Float64Array;
  /** 0 to 1: how far from the previous tick to the latest one. */
  alpha: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** Real time in ms, for effects that pulse. */
  now: number;
}

interface Projected {
  X: number;
  Y: number;
  s: number;
}

interface TrackLayout {
  track: Track;
  segLength: number;
  segCurve: Float32Array;
  lineSeg: number;
  /** Half the racing surface's width, at the apron and wall lines. */
  edge: number;
  laneLines: number[];
}

function layoutFor(track: Track): TrackLayout {
  const segLength = track.length / SEGMENTS;
  const segCurve = new Float32Array(SEGMENTS);
  const { straight: ls, radius: r } = track;
  for (let i = 0; i < SEGMENTS; i++) {
    const m = (i + 0.5) * segLength;
    const inCorner = (m >= ls && m < ls + Math.PI * r) || m >= 2 * ls + Math.PI * r;
    segCurve[i] = inCorner ? -CURVE : 0;
  }
  const edge = (track.lanes * track.laneWidth) / 2 + 0.5;
  const laneLines: number[] = [];
  for (let i = 0; i < track.lanes - 1; i++) laneLines.push(laneOffset(track, i + 0.5));
  return {
    track,
    segLength,
    segCurve,
    lineSeg: Math.floor(track.startLine / segLength),
    edge,
    laneLines,
  };
}

export interface Renderer {
  draw(frame: Frame): void;
  setCamera(name: CameraName): void;
  destroy(): void;
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  camera: CameraName = DEFAULT_CAMERA,
): Renderer {
  let cam: { back: number; height: number; horizon: number } = CAMERAS[camera];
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
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let layout: TrackLayout | null = null;
  let mapPath: Path2D | null = null;
  const xs = new Float32Array(DRAW_DISTANCE + 2);
  let camX = 0;
  let roll = 0;
  let skyX = 0;
  let depth = 0.9;
  let lastRace: RaceState | null = null;

  const segC = (i: number) => {
    if (!layout) return 0;
    return layout.segCurve[((i % SEGMENTS) + SEGMENTS) % SEGMENTS] ?? 0;
  };

  function quad(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number,
    col: string,
  ) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  function poly(q: Projected[], col: string) {
    const first = q[0];
    if (!first) return;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(first.X, first.Y);
    for (let i = 1; i < q.length; i++) {
      const p = q[i];
      if (p) ctx.lineTo(p.X, p.Y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function carBox(
    c: Car,
    s: number,
    lane: number,
    color: string,
    track: Track,
    P3: (s: number, lat: number, h: number) => Projected | null,
  ) {
    const hw = tuning.CAR_WIDTH / 2;
    const hb = 1.9;
    const cw = hw * 0.78;
    const hr = 3.5;
    const zr = s - tuning.CAR_LENGTH / 2;
    const zf = s + tuning.CAR_LENGTH / 2;
    const zc0 = zr + 3.2;
    const zc1 = s + 1.6;
    const lat = laneOffset(track, lane);
    const p = (z: number, dx: number, h: number) => P3(z, lat + dx, h);
    // Every corner of the body has to be on screen, or the car isn't drawn.
    const all = (pts: (Projected | null)[]): Projected[] | null =>
      pts.every((q): q is Projected => q !== null) ? pts : null;

    const r0 = p(zr, 0, 0);
    if (!r0) return;
    const base = all([p(zr, -hw, 0), p(zr, hw, 0), p(zf, hw, 0), p(zf, -hw, 0)]);
    if (!base) return;
    const shadow = all([
      p(zr - 0.6, -hw - 0.6, 0),
      p(zr - 0.6, hw + 0.6, 0),
      p(zf + 0.4, hw + 0.6, 0),
      p(zf + 0.4, -hw - 0.6, 0),
    ]);
    if (shadow) poly(shadow, SCENE.shadow);

    const side = r0.X < W / 2 ? hw : -hw;
    const cside = side * 0.78;
    const dark = shade(color, 0.62);
    const lite = shade(color, 1.18);
    const draw = (pts: (Projected | null)[], col: string) => {
      const q = all(pts);
      if (q) poly(q, col);
    };

    draw([p(zr, side, 0), p(zf, side, 0), p(zf, side, hb), p(zr, side, hb)], dark);
    ctx.fillStyle = SCENE.tire;
    for (const zz of [zr + 2.4, zf - 2.4]) {
      const a = p(zz - 1.3, side, 0);
      const b = p(zz + 1.3, side, 1.1);
      if (a && b) {
        ctx.fillRect(Math.min(a.X, b.X), b.Y, Math.max(2, Math.abs(b.X - a.X)), a.Y - b.Y);
      }
    }
    draw([p(zr, -hw, hb), p(zr, hw, hb), p(zf, hw, hb), p(zf, -hw, hb)], lite);
    draw([p(zr, -hw, 0), p(zr, hw, 0), p(zr, hw, hb), p(zr, -hw, hb)], color);

    const rb = p(zr, -hw, 0);
    const rt = p(zr, hw, hb);
    if (rb && rt) {
      const fw = rt.X - rb.X;
      const fh = rb.Y - rt.Y;
      ctx.fillStyle = SCENE.bumper;
      ctx.fillRect(rb.X - fw * 0.02, rb.Y - fh * 0.42, fw * 0.17, fh * 0.42);
      ctx.fillRect(rt.X - fw * 0.15, rb.Y - fh * 0.42, fw * 0.17, fh * 0.42);
      ctx.fillStyle = SCENE.taillight;
      ctx.fillRect(rb.X + fw * 0.07, rt.Y + fh * 0.22, fw * 0.17, fh * 0.16);
      ctx.fillRect(rt.X - fw * 0.24, rt.Y + fh * 0.22, fw * 0.17, fh * 0.16);
      ctx.fillStyle = SCENE.diffuser;
      ctx.fillRect(rb.X + fw * 0.12, rb.Y - fh * 0.3, fw * 0.76, fh * 0.13);
    }
    draw(
      [
        p(zr - 0.15, -hw * 1.02, hb),
        p(zr - 0.15, hw * 1.02, hb),
        p(zr - 0.15, hw * 1.02, hb + 0.35),
        p(zr - 0.15, -hw * 1.02, hb + 0.35),
      ],
      SCENE.spoiler,
    );
    draw(
      [
        p(zc0, cside, hb),
        p(zc1, cside, hb),
        p(zc1, cside * 0.92, hr),
        p(zc0 + 1.4, cside * 0.92, hr),
      ],
      SCENE.glass,
    );
    draw(
      [
        p(zc0 + 1.4, -cw * 0.92, hr),
        p(zc0 + 1.4, cw * 0.92, hr),
        p(zc1, cw * 0.92, hr),
        p(zc1, -cw * 0.92, hr),
      ],
      color,
    );
    draw(
      [p(zc0, -cw, hb), p(zc0, cw, hb), p(zc0 + 1.4, cw * 0.92, hr), p(zc0 + 1.4, -cw * 0.92, hr)],
      SCENE.windshield,
    );
    const n1 = p(zc0 + 1.4, -cw * 0.6, hr);
    const n2 = p(zc1, cw * 0.6, hr);
    if (n1 && n2) {
      const tw = Math.abs(n2.X - n1.X);
      if (tw > 12) {
        const size = Math.round(Math.min(tw * 0.55, Math.abs(n1.Y - n2.Y) * 1.4 + tw * 0.2));
        ctx.fillStyle = SCENE.roofNumber;
        ctx.font = `${size}px ${font.display}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.num, (n1.X + n2.X) / 2, (n1.Y + n2.Y) / 2);
      }
    }
  }

  function draw(frame: Frame) {
    const { race, prevS, prevLane, alpha, now } = frame;
    if (!W || !H) return;
    if (race !== lastRace || !layout || layout.track !== race.track) {
      layout = layoutFor(race.track);
      mapPath = null;
      lastRace = race;
    }
    const L = layout;
    const track = race.track;
    const fdt = Math.min(0.05, frame.dt);

    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    const carS = (c: Car) => lerp(prevS[c.id] ?? c.s, c.s);
    const carLane = (c: Car) => lerp(prevLane[c.id] ?? c.lane, c.lane);

    const P = playerCar(race);
    const pS = carS(P);
    const pLane = carLane(P);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Landscape framing: horizon a little above a third of the way down.
    const F = Math.min(W / 2, H * 0.9);
    const FY = Math.min(H * 0.9, F * 1.7);
    const HY = H * cam.horizon;
    const camZ = pS - cam.back;
    const base = Math.floor(camZ / L.segLength);
    const frac = camZ / L.segLength - base;
    const cur = segC(Math.floor(pS / L.segLength));

    const pl = race.player;
    const targetDepth = pl.sling > 0 ? 0.78 : pl.boost > 0 ? 0.84 : 0.9;
    depth += (targetDepth - depth) * Math.min(1, fdt * 6);
    camX += (laneOffset(track, pLane) * 0.85 - camX) * Math.min(1, fdt * 7);
    roll += ((cur ? 0.05 : 0) - roll) * Math.min(1, fdt * 2.5);
    skyX += cur * P.v * fdt * 9;
    const shake = P.spin > 0 ? Math.sin(now / 28) * P.spin * 4 : 0;

    let x = 0;
    let dx = -segC(base) * frac;
    for (let n = 0; n <= DRAW_DISTANCE; n++) {
      xs[n] = x;
      x += dx;
      dx += segC(base + n);
    }
    const xsAt = (n: number) => xs[n] ?? 0;
    const pj = (z: number, wx: number): Projected => {
      const s = depth / z;
      return { X: W / 2 + (wx - camX - shake) * s * F, Y: HY + cam.height * s * FY, s };
    };
    const lx = (p: Projected, o: number) => p.X + o * p.s * F;

    ctx.save();
    ctx.translate(W / 2, H * 0.8);
    ctx.rotate(roll);
    ctx.translate(-W / 2, -H * 0.8);

    // Sky and stands.
    const g = ctx.createLinearGradient(0, -H * 0.3, 0, HY);
    g.addColorStop(0, SCENE.skyTop);
    g.addColorStop(0.6, SCENE.skyMid);
    g.addColorStop(1, SCENE.skyHorizon);
    ctx.fillStyle = g;
    ctx.fillRect(-W, -H, W * 3, HY + H);
    const sx = ((skyX % 200) + 200) % 200;
    ctx.fillStyle = SCENE.standsBase;
    ctx.fillRect(-W, HY - 26, W * 3, 26);
    for (let k = -W - 200; k < W * 2 + 200; k += 200) {
      const bx = k + sx;
      ctx.fillStyle = SCENE.stands;
      ctx.fillRect(bx, HY - 40, 150, 40);
      ctx.fillStyle = SCENE.standsLights;
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 18; c++)
          if ((c * 7 + r * 3 + k) % 5) ctx.fillRect(bx + 4 + c * 8, HY - 36 + r * 8, 3, 3);
      ctx.fillStyle = SCENE.pole;
      ctx.fillRect(bx + 170, HY - 78, 4, 78);
      ctx.fillStyle = SCENE.lamp;
      ctx.fillRect(bx + 160, HY - 84, 24, 8);
      ctx.fillStyle = SCENE.lampGlow;
      ctx.beginPath();
      ctx.moveTo(bx + 160, HY - 76);
      ctx.lineTo(bx + 184, HY - 76);
      ctx.lineTo(bx + 230, HY);
      ctx.lineTo(bx + 114, HY);
      ctx.fill();
    }
    ctx.fillStyle = SCENE.grass;
    ctx.fillRect(-W, HY, W * 3, H * 2);

    // Road, far to near.
    const E = L.edge;
    for (let n = DRAW_DISTANCE - 1; n >= 0; n--) {
      let z1 = (base + n) * L.segLength - camZ;
      const z2 = z1 + L.segLength;
      if (z2 <= NEAR) continue;
      z1 = Math.max(z1, NEAR);
      const a = pj(z1, xsAt(n));
      const b = pj(z2, xsAt(n + 1));
      const k = base + n;
      const alt = (k >> 1) & 1;
      quad(-W, a.Y, W * 2, a.Y, W * 2, b.Y, -W, b.Y, alt ? SCENE.grassAlt : SCENE.grass);
      quad(
        lx(a, -E - 7),
        a.Y,
        lx(a, -E),
        a.Y,
        lx(b, -E),
        b.Y,
        lx(b, -E - 7),
        b.Y,
        alt ? SCENE.apronAlt : SCENE.apron,
      );
      quad(
        lx(a, -E),
        a.Y,
        lx(a, E + 0.3),
        a.Y,
        lx(b, E + 0.3),
        b.Y,
        lx(b, -E),
        b.Y,
        alt ? SCENE.asphaltAlt : SCENE.asphalt,
      );
      quad(
        lx(a, -E - 0.3),
        a.Y,
        lx(a, -E + 0.4),
        a.Y,
        lx(b, -E + 0.4),
        b.Y,
        lx(b, -E - 0.3),
        b.Y,
        SCENE.apronLine,
      );
      quad(
        lx(a, E - 0.5),
        a.Y,
        lx(a, E + 0.1),
        a.Y,
        lx(b, E + 0.1),
        b.Y,
        lx(b, E - 0.5),
        b.Y,
        SCENE.wallLine,
      );
      if (alt)
        for (const o of L.laneLines)
          quad(
            lx(a, o - 0.2),
            a.Y,
            lx(a, o + 0.2),
            a.Y,
            lx(b, o + 0.2),
            b.Y,
            lx(b, o - 0.2),
            b.Y,
            SCENE.laneLine,
          );
      if (((k % SEGMENTS) + SEGMENTS) % SEGMENTS === L.lineSeg) {
        const mid = pj(z1 + (z2 - z1) / 2, xsAt(n) + (xsAt(n + 1) - xsAt(n)) / 2);
        const checks = Math.round(E);
        const w = (2 * E) / checks;
        for (let c = 0; c < checks; c++)
          for (let r = 0; r < 2; r++) {
            const o1 = -E + c * w;
            const o2 = o1 + w;
            const pa = r ? mid : a;
            const pb = r ? b : mid;
            quad(
              lx(pa, o1),
              pa.Y,
              lx(pa, o2),
              pa.Y,
              lx(pb, o2),
              pb.Y,
              lx(pb, o1),
              pb.Y,
              (c + r) & 1 ? SCENE.checkerDark : SCENE.checkerLight,
            );
          }
      }
      const wa = lx(a, E + 0.3);
      const wb = lx(b, E + 0.3);
      const ta = a.Y - WALL_HEIGHT * a.s * FY;
      const tb = b.Y - WALL_HEIGHT * b.s * FY;
      quad(wa, a.Y, wb, b.Y, wb, tb, wa, ta, alt ? SCENE.wallAlt : SCENE.wall);
      quad(wa, ta, wb, tb, wb, tb - 6 * b.s * FY, wa, ta - 6 * a.s * FY, SCENE.fence);
      if (k % 4 === 0) {
        ctx.fillStyle = SCENE.fencePost;
        ctx.fillRect(
          wa - Math.max(1, a.s * F * 0.15),
          ta - 6 * a.s * FY,
          Math.max(1, a.s * F * 0.3),
          6 * a.s * FY,
        );
      }
    }

    // Cars, far to near. Cars just behind the player draw see-through.
    const P3 = (s2: number, lat: number, h: number): Projected | null => {
      const z = s2 - camZ;
      if (z < 1) return null;
      const r = (s2 - base * L.segLength) / L.segLength;
      const n = Math.floor(r);
      if (n < 0 || n >= DRAW_DISTANCE) return null;
      const cx = xsAt(n) + (xsAt(n + 1) - xsAt(n)) * (r - n);
      const sc = depth / z;
      return {
        X: W / 2 + (cx + lat - camX - shake) * sc * F,
        Y: HY + (cam.height - h) * sc * FY,
        s: sc,
      };
    };
    const visible = race.cars
      .map((c) => ({ c, s: carS(c), lane: carLane(c) }))
      .filter((v) => v.c.isPlayer || v.s > camZ + 16)
      .sort((p, q) => q.s - p.s);
    for (const v of visible) {
      // Cars behind the player draw see-through, so they never hide the road ahead.
      const ghost = !v.c.isPlayer && v.s < pS - 1;
      if (ghost) ctx.globalAlpha = 0.4;
      carBox(v.c, v.s, v.lane, carColor(v.c, race), track, P3);
      ctx.globalAlpha = 1;
    }
    const hz = ctx.createLinearGradient(0, HY, 0, HY + H * 0.1);
    hz.addColorStop(0, `rgba(${SCENE.haze},.38)`);
    hz.addColorStop(1, `rgba(${SCENE.haze},0)`);
    ctx.fillStyle = hz;
    ctx.fillRect(-W, HY, W * 3, H * 0.1);
    ctx.restore();

    // Speed lines and spotter arrows.
    if (race.phase === 'race') {
      const on = pl.sling > 0 || pl.boost > 0 || P.drafting;
      if (on) {
        const col = pl.sling > 0 ? '255,150,40' : pl.boost > 0 ? '255,210,63' : '255,255,255';
        const R0 = Math.hypot(W, H) * 0.5;
        ctx.strokeStyle = `rgba(${col},${P.drafting && !(pl.sling > 0) ? 0.22 : 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 14; k++) {
          const ang = k * 2.399 + 0.3;
          const t = (now / (pl.sling > 0 ? 60 : 110) + k * 0.37) % 1;
          const r = R0 * (0.45 + t * 0.7);
          ctx.moveTo(W / 2 + Math.cos(ang) * r, HY + Math.sin(ang) * r * 0.8);
          ctx.lineTo(W / 2 + Math.cos(ang) * (r + 40), HY + Math.sin(ang) * (r + 40) * 0.8);
        }
        ctx.stroke();
      }
      // Arrow beside the player's car, kept above the thumb clusters in the bottom corners.
      const py = Math.min(HY + cam.height * (depth / cam.back) * FY, H * 0.5 + 30);
      for (const [d, ax] of [
        [-1, 14],
        [1, W - 14],
      ] as const) {
        if (spotter(race, d) !== 'car') continue;
        ctx.fillStyle = `rgba(${SCENE.spotterArrow},${0.7 + 0.3 * Math.sin(now / 90)})`;
        ctx.beginPath();
        ctx.moveTo(ax, py - 30);
        ctx.lineTo(ax - d * 18, py - 48);
        ctx.lineTo(ax - d * 18, py - 12);
        ctx.fill();
      }
    }

    // Minimap, top right.
    const mapW = track.straight + 2 * track.radius + 40;
    const mapH = 2 * track.radius + 40;
    const ms = Math.min(0.22, W / 2200);
    if (!mapPath) {
      mapPath = new Path2D();
      for (let s = 0; s <= track.length; s += 2) {
        const [mx, my] = pos(track, s, 0);
        if (s) mapPath.lineTo(mx, my);
        else mapPath.moveTo(mx, my);
      }
      mapPath.closePath();
    }
    ctx.save();
    ctx.translate(W - 12 - (mapW * ms) / 2, 14 + (mapH * ms) / 2);
    ctx.fillStyle = SCENE.mapBack;
    ctx.fillRect((-mapW * ms) / 2 - 6, (-mapH * ms) / 2 - 6, mapW * ms + 12, mapH * ms + 12);
    ctx.scale(ms, ms);
    ctx.strokeStyle = SCENE.mapTrack;
    ctx.lineWidth = 26;
    ctx.stroke(mapPath);
    for (const c of race.cars) {
      const [mx, my] = pos(track, carS(c), laneOffset(track, carLane(c)));
      ctx.fillStyle = c.isPlayer ? SCENE.mapPlayer : carColor(c, race);
      ctx.beginPath();
      ctx.arc(mx, my, c.isPlayer ? 11 : 7.5, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    draw,
    setCamera(name: CameraName) {
      cam = CAMERAS[name];
    },
    destroy() {
      ro.disconnect();
    },
  };
}

/** AI cars are colored in grid order, skipping the player, as in the prototype. */
function carColor(c: Car, race: RaceState): string {
  if (c.isPlayer) return PLAYER_COLOR;
  return aiColor(c.id < race.playerIndex ? c.id : c.id - 1);
}
