/**
 * Pseudo-3D chase-cam renderer, ported from prototype/index.html.
 *
 * Reads sim state and never writes to it. Camera smoothing (lane follow, roll,
 * zoom on boost) is render-only state kept here.
 */
import {
  carAhead,
  laneOffset,
  playerCar,
  pos,
  runningOrder,
  spotter,
  tuning,
  type Car,
  type RaceState,
  type Track,
} from '../sim';
import { driverByNumber, type SponsorMark } from '../data/roster';
import { color, font } from '../ui/tokens';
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

  // Fixed scuff spots on the rear bumper (x, y as fractions of the face), revealed
  // one at a time as damage builds. Purely cosmetic: the sim owns the real damage.
  const SCUFFS = [
    [0.08, 0.62],
    [0.78, 0.7],
    [0.3, 0.12],
    [0.62, 0.08],
    [0.02, 0.2],
    [0.86, 0.3],
  ] as const;
  function scuffs(x: number, y: number, w: number, h: number, damage: number, col: string) {
    const n = Math.min(SCUFFS.length, Math.ceil(damage / (100 / SCUFFS.length)));
    ctx.fillStyle = col;
    for (const [fx, fy] of SCUFFS.slice(0, n)) {
      ctx.fillRect(x + fx * w, y + fy * h, Math.max(2, w * 0.14), Math.max(1, h * 0.14));
    }
  }

  function carBox(
    c: Car,
    s: number,
    lane: number,
    livery: Livery,
    track: Track,
    P3: (s: number, lat: number, h: number) => Projected | null,
    damage = 0,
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

    const color = livery.primary;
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
    if (rb && rt) rearLivery(rb.X, rt.Y, rt.X - rb.X, rb.Y - rt.Y, livery, c.num);
    if (rb && rt && damage > 0) scuffs(rb.X, rt.Y, rt.X - rb.X, rb.Y - rt.Y, damage, dark);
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
  }

  /**
   * The rear of the car, which is what you see most: sponsor colors, the
   * sponsor's mark on a bumper band, and the car number in the band's corner.
   */
  function rearLivery(x: number, y: number, fw: number, fh: number, livery: Livery, num: string) {
    ctx.fillStyle = SCENE.taillight;
    ctx.fillRect(x + fw * 0.07, y + fh * 0.16, fw * 0.17, fh * 0.16);
    ctx.fillRect(x + fw * 0.76, y + fh * 0.16, fw * 0.17, fh * 0.16);
    // Bumper band in the sponsor's second color.
    const bx = x + fw * 0.05;
    const by = y + fh * 0.4;
    const bw = fw * 0.9;
    const bh = fh * 0.38;
    ctx.fillStyle = livery.secondary;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = SCENE.bumper;
    ctx.fillRect(x, y + fh * 0.8, fw, fh * 0.2);
    if (fw < 14) return;
    // Mark on the left two thirds of the band, number on the right.
    const pad = bh * 0.18;
    drawMark(livery.mark, bx + pad, by + pad, bw * 0.62 - pad * 2, bh - pad * 2, livery.primary);
    if (fw >= 22) {
      const size = Math.max(6, Math.round(bh * 0.95));
      ctx.fillStyle = livery.primary;
      ctx.font = `${size}px ${font.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(num, bx + bw * 0.81, by + bh * 0.54);
    }
  }

  function drawMark(mark: SponsorMark, x: number, y: number, w: number, h: number, col: string) {
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) / 2;
    switch (mark) {
      case 'stripe':
        ctx.fillRect(x, cy - h * 0.18, w, h * 0.36);
        break;
      case 'bars':
        for (let i = 0; i < 3; i++) ctx.fillRect(x + (w * (i * 2 + 1)) / 7, y, w / 7, h);
        break;
      case 'split':
        ctx.fillRect(x, y, w * 0.5, h);
        break;
      case 'dot':
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'ring':
        ctx.lineWidth = Math.max(1, r * 0.4);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'diamond':
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + h * 0.7, cy);
        ctx.lineTo(cx, y + h);
        ctx.lineTo(cx - h * 0.7, cy);
        ctx.fill();
        break;
      case 'chevron':
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx, y + h * 0.55);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h * 0.45);
        ctx.lineTo(cx, y + h);
        ctx.lineTo(x, y + h * 0.45);
        ctx.fill();
        break;
    }
  }

  /** A short name tag above a car: a sponsor-color chip and the driver's last name. */
  const tagBoxes: { x: number; y: number; w: number; h: number }[] = [];

  function nameTag(X: number, Y: number, name: string, chip: string) {
    const size = 12;
    ctx.font = `${size}px ${font.body}`;
    const tw = ctx.measureText(name).width;
    const w = tw + 18;
    const h = 18;
    const x = Math.round(X - w / 2);
    let y = Math.round(Y - h - 2);
    // Nudge up until it clears the tags already drawn this frame.
    for (let tries = 0; tries < 4; tries++) {
      const hit = tagBoxes.find(
        (b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y,
      );
      if (!hit) break;
      y = hit.y - h - 2;
    }
    tagBoxes.push({ x, y, w, h });
    ctx.fillStyle = color.glass;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = chip;
    ctx.fillRect(x + 5, y + 5, 4, h - 10);
    ctx.fillStyle = color.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x + 13, y + h / 2 + 0.5);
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
    // Chase view: the camera turns with the road so your car stays put on
    // screen through the corners. The road bends by xs at each depth; turning
    // the camera to face your car is a constant sideways shift on screen.
    const rP = (pS - base * L.segLength) / L.segLength;
    const nP = Math.floor(rP);
    const curveAtCar = xsAt(nP) + (xsAt(nP + 1) - xsAt(nP)) * (rP - nP);
    const yaw = (curveAtCar / Math.max(1, pS - camZ)) * depth * F;
    const pj = (z: number, wx: number): Projected => {
      const s = depth / z;
      return { X: W / 2 + (wx - camX - shake) * s * F - yaw, Y: HY + cam.height * s * FY, s };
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
        X: W / 2 + (cx + lat - camX - shake) * sc * F - yaw,
        Y: HY + (cam.height - h) * sc * FY,
        s: sc,
      };
    };
    const visible = race.cars
      .map((c) => {
        // Draw each car where it is on the track relative to you, so a car a
        // lap down still shows up in front of you.
        const d = carS(c) - pS;
        return { c, s: pS + d - track.length * Math.round(d / track.length), lane: carLane(c) };
      })
      .filter((v) => v.c.isPlayer || v.s > camZ + 26)
      .sort((p, q) => q.s - p.s);
    for (const v of visible) {
      // Cars behind the player draw see-through, so they never hide the road ahead.
      const ghost = !v.c.isPlayer && v.s < pS - 1;
      if (ghost) ctx.globalAlpha = 0.4;
      const dmg = v.c.isPlayer ? race.player.damage : 0;
      carBox(v.c, v.s, v.lane, liveryFor(v.c, race), track, P3, dmg);
      ctx.globalAlpha = 1;
    }
    // Name tags on the car ahead in your lane and the cars alongside.
    if (race.phase !== 'countdown' || race.clock > 1) {
      const [ahead, gapAhead] = carAhead(race, P);
      tagBoxes.length = 0;
      for (const v of visible) {
        if (v.c.isPlayer) continue;
        const alongside = v.s - pS > -8 && v.s - pS < 18 && Math.abs(v.lane - pLane) > 0.6;
        const isAhead = v.c === ahead && gapAhead < 70;
        if (!alongside && !isAhead) continue;
        const top = P3(v.s - tuning.CAR_LENGTH / 2, laneOffset(track, v.lane), 4.2);
        const d = driverByNumber(v.c.num);
        if (top && d) nameTag(top.X, top.Y, d.last, d.sponsor.primary);
      }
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
    // In a big pack, only the leader and the cars racing you keep their colors;
    // the rest are gray, and the player is drawn last, on top, with an outline.
    const order = runningOrder(race);
    const me = order.indexOf(P);
    const leader = order[0];
    for (let i = order.length - 1; i >= 0; i--) {
      const c = order[i];
      if (!c || c.isPlayer) continue;
      const [mx, my] = pos(track, carS(c), laneOffset(track, carLane(c)));
      const near = Math.abs(i - me) <= 2 || race.cars.length <= 12;
      ctx.fillStyle = near || c === leader ? liveryFor(c, race).primary : SCENE.mapField;
      ctx.beginPath();
      ctx.arc(mx, my, near ? 8 : 6.5, 0, 2 * Math.PI);
      ctx.fill();
      if (c === leader) {
        ctx.strokeStyle = SCENE.mapLeader;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    const [px, py2] = pos(track, pS, laneOffset(track, pLane));
    ctx.fillStyle = SCENE.mapPlayer;
    ctx.strokeStyle = SCENE.mapOutline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py2, 12, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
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

interface Livery {
  primary: string;
  secondary: string;
  mark: SponsorMark;
}

/** Sponsor colors from the roster by car number, or generated colors for unknown cars. */
function liveryFor(c: Car, race: RaceState): Livery {
  const d = driverByNumber(c.num);
  if (d) return d.sponsor;
  if (c.isPlayer) return { primary: PLAYER_COLOR, secondary: SCENE.roofNumber, mark: 'chevron' };
  const primary = aiColor(c.id < race.playerIndex ? c.id : c.id - 1);
  return { primary, secondary: shade(primary, 0.5), mark: 'stripe' };
}
