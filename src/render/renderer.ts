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
import { at, worldFor } from './world';
import { drawCar, sponsorLivery, type Livery } from './cars';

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
/** How far the skyline slides per radian the camera turns, px. */
const SKY_PER_RADIAN = 300;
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
  /** Length of one road segment (about 5 units, so every track is drawn as finely). */
  segLength: number;
  /** Segments drawn ahead of the camera. */
  drawSegs: number;
  /** Half the racing surface's width, at the apron and wall lines. */
  edge: number;
  /** How far the infield grass stripes reach inside the apron. */
  infield: number;
  laneLines: number[];
}

function layoutFor(track: Track): TrackLayout {
  const n = Math.max(60, Math.round(track.length / 5));
  const segLength = track.length / n;
  const W = worldFor(track);
  let minR = Infinity;
  for (const k of W.k) if (k > 0) minR = Math.min(minR, 1 / k);
  const edge = (track.lanes * track.laneWidth) / 2 + 0.5;
  const laneLines: number[] = [];
  for (let i = 0; i < track.lanes - 1; i++) laneLines.push(laneOffset(track, i + 0.5));
  return {
    track,
    segLength,
    // Up the track about 600 units, but never more than half a lap plus a bit.
    drawSegs: Math.min(Math.round(600 / segLength), Math.round(n * 0.62)),
    edge,
    infield: Math.max(6, Math.min(30, minR - edge - 14)),
    laneLines,
  };
}

/** Top-down x/y for the minimap (y flipped so laps run counterclockwise on screen). */
function mapPos(track: Track, s: number, offset: number): [number, number] {
  const q = at(worldFor(track), s);
  return [q.x + Math.sin(q.h) * offset, -(q.y - Math.cos(q.h) * offset)];
}

const wrapAngle = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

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
  // The notch and home bar: the minimap and spotter arrows stay inside them.
  // A hidden probe resolves the page's --safe-* insets (style.css) to pixels.
  const probe = document.createElement('div');
  probe.className = 'safe-probe';
  probe.setAttribute('aria-hidden', 'true');
  canvas.parentElement?.append(probe);
  const safe = { l: 0, r: 0, t: 0 };
  const resize = () => {
    dpr = Math.min(maxScale, window.devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    const ps = getComputedStyle(probe);
    safe.l = parseFloat(ps.paddingLeft) || 0;
    safe.r = parseFloat(ps.paddingRight) || 0;
    safe.t = parseFloat(ps.paddingTop) || 0;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let layout: TrackLayout | null = null;
  let mapPath: Path2D | null = null;
  let camX = 0;
  let roll = 0;
  let pitch = 0;
  let options: RenderOptions = { reducedMotion: false, colorBlind: false };
  let skyX = 0;
  let depth = 0.9;
  let lastRace: RaceState | null = null;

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
    const Wd = worldFor(race.track);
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
    const pl = race.player;
    const targetDepth = pl.boost > 0 ? 0.84 : 0.9;
    depth += (targetDepth - depth) * Math.min(1, fdt * 6);
    camX += (laneOffset(track, pLane) * 0.85 - camX) * Math.min(1, fdt * 7);

    // True 3D chase camera: it sits on the track behind your car, at the
    // lateral spot it is easing toward, and looks at your car, so the car stays
    // put on screen and the track bends around it as it really curves.
    // The camera keeps a straight-line distance of `cam.back` to your car, so
    // in a tight turn it slides further back around the corner instead of
    // closing in (which would drop your car down the screen).
    const pp = at(Wd, pS);
    let camS = pS - cam.back;
    let cp = at(Wd, camS);
    for (let i = 0; i < 4; i++) {
      const gap = Math.hypot(pp.x - cp.x, pp.y - cp.y);
      if (Math.abs(cam.back - gap) < 0.05) break;
      camS -= cam.back - gap;
      cp = at(Wd, camS);
    }
    const camPX = cp.x + Math.sin(cp.h) * camX;
    const camPY = cp.y - Math.cos(cp.h) * camX;
    const aimX = pp.x + Math.sin(pp.h) * camX;
    const aimY = pp.y - Math.cos(pp.h) * camX;
    const camH = cp.h + wrapAngle(Math.atan2(aimY - camPY, aimX - camPX) - cp.h);
    const fx = Math.cos(camH);
    const fy = Math.sin(camH);
    // Turns in, scaled to the prototype oval's corner (radius 95).
    const turn = Math.min(1, pp.k * 95);
    // Roll and lift scale with the track's banking (22° is the prototype's feel).
    const bank = track.banking / 22;
    const still = options.reducedMotion;
    roll += ((still ? 0 : 0.05 * bank * turn) - roll) * Math.min(1, fdt * 2.5);
    pitch += ((still ? 0 : 0.012 * bank * turn) - pitch) * Math.min(1, fdt * 2);
    skyX = -camH * SKY_PER_RADIAN;
    const shake = P.spin > 0 && !options.reducedMotion ? Math.sin(now / 28) * P.spin * 4 : 0;

    /** A track point in camera space: x to the right, z ahead, h up. */
    type C3 = [number, number, number];
    const toCam = (s: number, o: number, h: number): C3 => {
      const q = at(Wd, s);
      const wx = q.x + Math.sin(q.h) * o - camPX;
      const wy = q.y - Math.cos(q.h) * o - camPY;
      return [wx * fy - wy * fx, wx * fx + wy * fy, h];
    };
    const project = (p: C3): Projected => {
      const sc = depth / p[1];
      return {
        X: W / 2 + (p[0] - shake) * sc * F,
        Y: HY + (cam.height - p[2]) * sc * FY,
        s: sc,
      };
    };
    // A flat or upright face from camera-space corners, clipped at the near plane.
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

    // Road: segments from just behind the camera to well up the track, drawn
    // far to near by their depth (on a tight track the far side of the oval
    // can be nearer than the end of the turn you're in).
    const E = L.edge;
    const seg = L.segLength;
    const k0 = Math.floor((camS - 6) / seg);
    const segs: { k: number; z: number }[] = [];
    for (let j = 0; j < L.drawSegs; j++) {
      const k = k0 + j;
      const z = toCam((k + 0.5) * seg, 0, 0)[1];
      if (z > -E - 60) segs.push({ k, z });
    }
    segs.sort((p, q) => q.z - p.z);
    const lineK = Math.floor(track.startLine / seg);
    const nSeg = Math.round(track.length / seg);
    for (const { k } of segs) {
      const s1 = k * seg;
      const s2 = s1 + seg;
      const alt = (k >> 1) & 1;
      const band = (o1: number, o2: number, col: string, h1 = 0, h2 = 0) =>
        face([toCam(s1, o1, h1), toCam(s1, o2, h2), toCam(s2, o2, h2), toCam(s2, o1, h1)], col);
      if (alt) {
        band(E + 0.3, E + 60, scene.grassAlt);
        band(-E - 7 - L.infield, -E - 7, scene.grassAlt);
      }
      band(-E - 7, -E, alt ? SCENE.apronAlt : SCENE.apron);
      band(-E, E + 0.3, alt ? scene.asphaltAlt : scene.asphalt);
      band(-E - 0.3, -E + 0.4, SCENE.apronLine);
      band(E - 0.5, E + 0.1, SCENE.wallLine);
      if (alt) for (const o of L.laneLines) band(o - 0.2, o + 0.2, SCENE.laneLine);
      if (((k % nSeg) + nSeg) % nSeg === lineK) {
        const checks = Math.round(E);
        const w = (2 * E) / checks;
        const sm = s1 + seg / 2;
        for (let c = 0; c < checks; c++)
          for (let r = 0; r < 2; r++) {
            const o1 = -E + c * w;
            const o2 = o1 + w;
            const a = r ? sm : s1;
            const b = r ? s2 : sm;
            face(
              [toCam(a, o1, 0), toCam(a, o2, 0), toCam(b, o2, 0), toCam(b, o1, 0)],
              (c + r) & 1 ? SCENE.checkerDark : SCENE.checkerLight,
            );
          }
      }
      // The outside wall and the catch fence on it.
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
      // Infield props on the inside grass, every few segments.
      if (k % PROP_EVERY === 0) {
        const idx = Math.floor(k / PROP_EVERY);
        const prop =
          scene.infield[
            ((idx % scene.infield.length) + scene.infield.length) % scene.infield.length
          ];
        const po = -E - 7 - Math.min(19 + (Math.abs(idx * 7) % 4) * 3, L.infield - 4);
        const p = toCam(s1, po, 0);
        if (prop && p[1] > NEAR) {
          const a = project(p);
          if (a.s * F <= PROP_MAX_SCALE)
            drawProp(ctx, scene, prop, a.X, a.Y, a.s * F, a.s * FY, Math.abs(idx));
        }
      }
    }

    // Cars, far to near. Cars just behind the player draw see-through.
    const P3 = (s2: number, lat: number, h: number): Projected | null => {
      const p = toCam(s2, lat, h);
      if (p[1] < 1) return null;
      return project(p);
    };
    const visible = race.cars
      .map((c) => {
        // Draw each car where it is on the track relative to you, so a car a
        // lap down still shows up in front of you.
        const d = carS(c) - pS;
        return { c, s: pS + d - track.length * Math.round(d / track.length), lane: carLane(c) };
      })
      .filter((v) => v.c.isPlayer || v.s > camS + 26)
      .map((v) => ({ ...v, z: toCam(v.s, laneOffset(track, v.lane), 0)[1] }))
      .sort((p, q) => q.z - p.z);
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
      // Arrows either side of the player's car, inside the HUD: clear of the
      // running order board, the meters over the pedals and the notch.
      const py = Math.min(HY + cam.height * (depth / cam.back) * FY, H * 0.5 + 48);
      const side = Math.min(120, W * 0.14);
      for (const [d, ax] of [
        [-1, W / 2 - side],
        [1, W / 2 + side],
      ] as const) {
        if (spotter(race, d) !== 'car') continue;
        const arrow = options.colorBlind ? SCENE.spotterArrowSafe : SCENE.spotterArrow;
        const pulse = options.reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(now / 90);
        ctx.fillStyle = `rgba(${arrow},${pulse})`;
        ctx.beginPath();
        ctx.moveTo(ax, py - 30);
        ctx.lineTo(ax - d * 18, py - 48);
        ctx.lineTo(ax - d * 18, py - 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = color.outline;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Minimap, top right.
    let mapW = track.straight + 2 * track.radius + 40;
    let mapH = 2 * track.radius + 40;
    let mcx = 0;
    let mcy = 0;
    if (track.shape) {
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      for (let s = 0; s < track.length; s += 4) {
        const [x, y] = mapPos(track, s, 0);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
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
    ctx.translate(W - safe.r - 14 - (mapW * ms) / 2, safe.t + 14 + (mapH * ms) / 2);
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
      probe.remove();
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
