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
  toMph,
  tuning,
  type Car,
  type RaceState,
  type Track,
} from '../sim';
import { activeBody, carNumber, driverByNumber } from '../data/roster';
import { color, font } from '../ui/tokens';
import { aiColor, PLAYER_COLOR, SCENE, shade } from './palette';
import { drawBackdrop, drawProp, sceneFor } from './scenery';
import { curvatureAt, pathPos, pieces, scaleTo, type Path } from '../sim/shape';
import { drawCar, sponsorLivery, type Livery } from './cars';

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
/** An infield prop every this many road segments. */
const PROP_EVERY = 9;
/** Props draw only once they're this small (screen px per track unit), so they never loom over the HUD. */
const PROP_MAX_SCALE = 2.2;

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

const shapeCache = new Map<string, Path>();
function shapePath(track: Track): Path | null {
  if (!track.shape) return null;
  let p = shapeCache.get(track.id);
  if (!p) {
    p = pieces(scaleTo(track.shape, track.length));
    shapeCache.set(track.id, p);
  }
  return p;
}
function mapPos(track: Track, s: number, offset: number): [number, number] {
  const p = shapePath(track);
  if (!p) return pos(track, s, offset);
  const [x, y] = pathPos(p, s, offset);
  return [x, -y];
}

function layoutFor(track: Track): TrackLayout {
  const segLength = track.length / SEGMENTS;
  const segCurve = new Float32Array(SEGMENTS);
  const { straight: ls, radius: r } = track;
  const shaped = shapePath(track);
  for (let i = 0; i < SEGMENTS; i++) {
    const m = (i + 0.5) * segLength;
    if (shaped) {
      segCurve[i] = -Math.min(0.6, CURVE * 95 * curvatureAt(shaped, m));
      continue;
    }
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

export interface RenderOptions {
  reducedMotion: boolean;
  colorBlind: boolean;
}

export interface Renderer {
  draw(frame: Frame): void;
  setCamera(name: CameraName): void;
  /** Player settings that change the drawing: no roll or shake; yellow spotter arrows. */
  setOptions(options: RenderOptions): void;
  /** The most canvas pixels per CSS pixel (the frame budget lowers it on slow phones). */
  setScale(scale: number): void;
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
  let maxScale = 2;
  const resize = () => {
    dpr = Math.min(maxScale, window.devicePixelRatio || 1);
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
  let pitch = 0;
  let options: RenderOptions = { reducedMotion: false, colorBlind: false };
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
    // Banked corners lift the horizon a touch as the car climbs the banking.
    const HY = H * cam.horizon - pitch * H;
    const camZ = pS - cam.back;
    const base = Math.floor(camZ / L.segLength);
    const frac = camZ / L.segLength - base;
    const cur = segC(Math.floor(pS / L.segLength));

    const pl = race.player;
    const targetDepth = pl.boost > 0 ? 0.84 : 0.9;
    depth += (targetDepth - depth) * Math.min(1, fdt * 6);
    camX += (laneOffset(track, pLane) * 0.85 - camX) * Math.min(1, fdt * 7);
    // Roll and lift scale with the track's banking (22° is the prototype's feel).
    const bank = track.banking / 22;
    const still = options.reducedMotion;
    roll += ((cur && !still ? 0.05 * bank : 0) - roll) * Math.min(1, fdt * 2.5);
    pitch += ((cur && !still ? 0.012 * bank : 0) - pitch) * Math.min(1, fdt * 2);
    skyX += cur * P.v * fdt * 9;
    const shake = P.spin > 0 && !options.reducedMotion ? Math.sin(now / 28) * P.spin * 4 : 0;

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
    const scene = sceneFor(track);
    const sky = scene.sky;
    const g = ctx.createLinearGradient(0, -H * 0.3, 0, HY);
    g.addColorStop(0, sky.top);
    g.addColorStop(0.6, sky.mid);
    g.addColorStop(1, sky.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(-W, -H, W * 3, HY + H);
    drawBackdrop(ctx, scene, W, HY, skyX, dpr);
    ctx.fillStyle = scene.grass;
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
      quad(-W, a.Y, W * 2, a.Y, W * 2, b.Y, -W, b.Y, alt ? scene.grassAlt : scene.grass);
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
        alt ? scene.asphaltAlt : scene.asphalt,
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
      // Infield props on the inside grass, every few segments.
      if (k % PROP_EVERY === 0 && a.s * F <= PROP_MAX_SCALE) {
        const idx = Math.floor(k / PROP_EVERY);
        const prop =
          scene.infield[
            ((idx % scene.infield.length) + scene.infield.length) % scene.infield.length
          ];
        if (prop) {
          const o = -E - 26 - (Math.abs(idx * 7) % 4) * 3;
          drawProp(ctx, scene, prop, lx(a, o), a.Y, a.s * F, a.s * FY, Math.abs(idx));
        }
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
    const body = activeBody();
    for (const v of visible) {
      // Cars behind the player draw see-through, so they never hide the road ahead.
      const ghost = !v.c.isPlayer && v.s < pS - 1;
      if (ghost) ctx.globalAlpha = 0.4;
      const dmg = v.c.isPlayer ? race.player.damage : 0;
      const livery = liveryFor(v.c, race);
      const lat = laneOffset(track, v.lane);
      drawCar(ctx, { s: v.s, lat, livery, num: carNumber(v.c.num), damage: dmg, body }, P3);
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
    hz.addColorStop(0, `rgba(${sky.haze},.38)`);
    hz.addColorStop(1, `rgba(${sky.haze},0)`);
    ctx.fillStyle = hz;
    ctx.fillRect(-W, HY, W * 3, H * 0.1);
    ctx.restore();

    // Speed lines and spotter arrows.
    if (race.phase === 'race') {
      // Speed lines: bright for a launch, soft in the draft, and faint whenever
      // you're really flying (over about 175 mph: superspeedways).
      const mph = toMph(P.v, track);
      const fast = Math.max(0, Math.min(1, (mph - 175) / 30)) * 0.14;
      const on = (pl.boost > 0 || P.drafting || fast > 0.02) && !options.reducedMotion;
      if (on) {
        const col = pl.boost > 0 ? '255,210,63' : '255,255,255';
        const R0 = Math.hypot(W, H) * 0.5;
        const alpha = pl.boost > 0 ? 0.5 : P.drafting ? Math.max(0.22, fast) : fast;
        ctx.strokeStyle = `rgba(${col},${alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 14; k++) {
          const ang = k * 2.399 + 0.3;
          const t = ((now / 110) * (mph / 172) + k * 0.37) % 1;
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
        const arrow = options.colorBlind ? SCENE.spotterArrowSafe : SCENE.spotterArrow;
        const pulse = options.reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(now / 90);
        ctx.fillStyle = `rgba(${arrow},${pulse})`;
        ctx.beginPath();
        ctx.moveTo(ax, py - 30);
        ctx.lineTo(ax - d * 18, py - 48);
        ctx.lineTo(ax - d * 18, py - 12);
        ctx.fill();
      }
    }

    // Minimap, top right.
    let mapW = track.straight + 2 * track.radius + 40;
    let mapH = 2 * track.radius + 40;
    let mcx = 0;
    let mcy = 0;
    if (track.shape) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let s = 0; s < track.length; s += 4) {
        const [x, y] = mapPos(track, s, 0);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      mapW = x1 - x0 + 40;
      mapH = y1 - y0 + 40;
      mcx = (x0 + x1) / 2;
      mcy = (y0 + y1) / 2;
    }
    // Every track's map fits the same box (sized for the prototype oval).
    const ms = Math.min(0.22, W / 2200) * Math.min(430 / mapW, 230 / mapH);
    if (!mapPath) {
      mapPath = new Path2D();
      for (let s = 0; s <= track.length; s += 2) {
        const [mx, my] = mapPos(track, s, 0);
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
    ctx.translate(-mcx, -mcy);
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
      const [mx, my] = mapPos(track, carS(c), laneOffset(track, carLane(c)));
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
    const [px, py2] = mapPos(track, pS, laneOffset(track, pLane));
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
    setOptions(next: RenderOptions) {
      options = { ...next };
    },
    setScale(scale: number) {
      if (scale === maxScale) return;
      maxScale = scale;
      resize();
    },
    destroy() {
      ro.disconnect();
    },
  };
}

/** Sponsor colors from the roster by car number, or generated colors for unknown cars. */
function liveryFor(c: Car, race: RaceState): Livery {
  const d = driverByNumber(c.num);
  if (d) return sponsorLivery(d.sponsor);
  if (c.isPlayer) return { primary: PLAYER_COLOR, secondary: SCENE.roofNumber, mark: 'chevron' };
  const primary = aiColor(c.id < race.playerIndex ? c.id : c.id - 1);
  return { primary, secondary: shade(primary, 0.5), mark: 'stripe' };
}
