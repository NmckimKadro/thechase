/**
 * Scenery per track: the time of day (sky, grass, asphalt, stands, lights),
 * the size of the grandstands by track kind, a skyline on the horizon and the
 * things parked in the infield. `sceneFor` is pure data; the draw functions
 * paint it in the same flat, ink-outlined style as the cars.
 */
import type { Scenery, Track, TrackKind } from '../sim';
import { SCENE, shade } from './palette';

export type Horizon =
  | 'hills'
  | 'pines'
  | 'mesas'
  | 'city'
  | 'water'
  | 'flat'
  | 'mountains'
  | 'woods'
  | 'palms'
  | 'neon'
  | 'fields';
export type Prop = 'tree' | 'hauler' | 'billboard' | 'tower' | 'palm' | 'pond';

export interface SceneSet {
  sky: { top: string; mid: string; horizon: string; haze: string };
  grass: string;
  grassAlt: string;
  asphalt: string;
  asphaltAlt: string;
  stands: string;
  standsBase: string;
  /** The crowd: dots across the stands. */
  seats: string;
  /** Light towers on and glowing (dusk and night). */
  lit: boolean;
  lamp: string;
  lampGlow: string;
  /** Stars at night, a few flat clouds by day. */
  stars: boolean;
  clouds: boolean;
  /** Prop and skyline brightness: 1 by day, darker at dusk and night. */
  light: number;
  /** Grandstand height in px, block width, distance between blocks, rows of seats. */
  standH: number;
  standW: number;
  standStep: number;
  rows: number;
  /** A band of suites along the top of the stands (superspeedways). */
  suites: boolean;
  horizon: Horizon;
  /** Infield props, cycled along the lap. */
  infield: readonly Prop[];
}

type Time = Omit<
  SceneSet,
  'standH' | 'standW' | 'standStep' | 'rows' | 'suites' | 'horizon' | 'infield'
>;

const TIMES: Record<Scenery, Time> = {
  dusk: {
    sky: { top: SCENE.skyTop, mid: SCENE.skyMid, horizon: SCENE.skyHorizon, haze: SCENE.haze },
    grass: SCENE.grass,
    grassAlt: SCENE.grassAlt,
    asphalt: SCENE.asphalt,
    asphaltAlt: SCENE.asphaltAlt,
    stands: SCENE.stands,
    standsBase: SCENE.standsBase,
    seats: SCENE.standsLights,
    lit: true,
    lamp: SCENE.lamp,
    lampGlow: SCENE.lampGlow,
    stars: false,
    clouds: false,
    light: 0.8,
  },
  night: {
    sky: { top: '#05070f', mid: '#0f1430', horizon: '#2a3157', haze: '90,110,170' },
    grass: '#1f4c27',
    grassAlt: '#22532b',
    asphalt: '#2f3238',
    asphaltAlt: '#33363c',
    stands: '#1d2030',
    standsBase: '#15171f',
    seats: 'rgba(255,240,205,.32)',
    lit: true,
    lamp: '#fffbe8',
    lampGlow: 'rgba(255,246,216,.15)',
    stars: true,
    clouds: false,
    light: 0.55,
  },
  day: {
    sky: { top: '#3f7fc4', mid: '#79acdc', horizon: '#cfe3f0', haze: '210,225,240' },
    grass: '#3a8442',
    grassAlt: '#3e8b47',
    asphalt: '#45494f',
    asphaltAlt: '#4a4e55',
    stands: '#5d6577',
    standsBase: '#4a5060',
    seats: 'rgba(20,22,30,.28)',
    lit: false,
    lamp: '#b9bdc4',
    lampGlow: 'rgba(0,0,0,0)',
    stars: false,
    clouds: true,
    light: 1,
  },
};

const STANDS: Record<
  TrackKind,
  Pick<SceneSet, 'standH' | 'standW' | 'standStep' | 'rows' | 'suites'>
> = {
  // Short tracks: low bleachers with gaps between them.
  short: { standH: 24, standW: 120, standStep: 170, rows: 2, suites: false },
  intermediate: { standH: 40, standW: 150, standStep: 200, rows: 4, suites: false },
  // Superspeedways: one tall grandstand, suites along the top.
  superspeedway: { standH: 58, standW: 198, standStep: 200, rows: 6, suites: true },
};

/** Each track's skyline and infield. Tracks not listed get the default for their kind. */
const PLACES: Record<string, { horizon: Horizon; infield: readonly Prop[] }> = {
  bayshore: { horizon: 'palms', infield: ['tower', 'palm', 'billboard', 'hauler'] },
  'thunder-flats': { horizon: 'woods', infield: ['tower', 'hauler', 'billboard'] },
  'peach-state': { horizon: 'city', infield: ['tree', 'billboard', 'hauler'] },
  'lone-pine': { horizon: 'fields', infield: ['tree', 'billboard', 'tree'] },
  'queen-city': { horizon: 'city', infield: ['tower', 'billboard', 'hauler'] },
  'neon-valley': { horizon: 'neon', infield: ['billboard', 'tower', 'hauler'] },
  'south-beach': { horizon: 'palms', infield: ['palm', 'palm', 'hauler'] },
  'windy-city': { horizon: 'city', infield: ['hauler', 'billboard', 'tree'] },
  'music-city': { horizon: 'hills', infield: ['billboard', 'hauler', 'tower'] },
  'harbor-lights': { horizon: 'water', infield: ['tree', 'hauler', 'billboard'] },
  'red-mesa': { horizon: 'mesas', infield: ['billboard', 'hauler'] },
  palmetto: { horizon: 'pines', infield: ['tree', 'hauler', 'tree'] },
  'first-state': { horizon: 'hills', infield: ['tower', 'hauler', 'billboard'] },
  'tri-peaks': { horizon: 'mountains', infield: ['tree', 'tree', 'billboard'] },
  crossroads: { horizon: 'flat', infield: ['tower', 'billboard', 'hauler'] },
  'seneca-hollow': { horizon: 'woods', infield: ['tree', 'hauler', 'tree'] },
  'hill-country': { horizon: 'hills', infield: ['tower', 'hauler', 'billboard'] },
  'cedar-hollow': { horizon: 'mountains', infield: ['hauler', 'hauler', 'tree'] },
  'blue-ridge': { horizon: 'mountains', infield: ['hauler', 'tree', 'billboard'] },
  millbrook: { horizon: 'hills', infield: ['tree', 'tree', 'hauler'] },
  'the-handle': { horizon: 'woods', infield: ['pond', 'tree', 'pond', 'hauler', 'tree'] },
  'granite-falls': { horizon: 'pines', infield: ['hauler', 'billboard', 'tree'] },
};

const SURFACES = {
  concrete: ['#a9a9a3', '#b1b1ab'],
  dirt: ['#9b6a3f', '#a67448'],
} as const;

const KIND_PLACE: Record<TrackKind, { horizon: Horizon; infield: readonly Prop[] }> = {
  short: { horizon: 'hills', infield: ['hauler', 'tree'] },
  intermediate: { horizon: 'pines', infield: ['billboard', 'tree'] },
  superspeedway: { horizon: 'flat', infield: ['tower', 'hauler'] },
};

const cache = new Map<string, SceneSet>();

export function sceneFor(track: Pick<Track, 'id' | 'kind' | 'scenery' | 'surface'>): SceneSet {
  const key = `${track.id}|${track.kind}|${track.scenery}|${track.surface ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const set: SceneSet = {
    ...TIMES[track.scenery],
    ...STANDS[track.kind],
    ...(PLACES[track.id] ?? KIND_PLACE[track.kind]),
  };
  if (track.surface && track.surface !== 'asphalt') {
    const [a, b] = SURFACES[track.surface];
    const f = Math.max(set.light, 0.75);
    set.asphalt = shade(a, f);
    set.asphaltAlt = shade(b, f);
  }
  cache.set(key, set);
  return set;
}

/** Art colors for props and skylines (shaded by the time of day). */
const ART = {
  hill: '#2d5a3a',
  pine: '#1f4a30',
  mesa: '#b0573a',
  city: '#2b3245',
  window: '#ffd98a',
  water: '#2f6f9a',
  trunk: '#5a3b24',
  leaf: '#2f7a3a',
  haulers: ['#e9e9e4', '#1f6feb', '#e8332a', '#2a2d31', '#f2c230'],
  boards: ['#ff8a00', '#00a6c8', '#7a3cff', '#2bb673'],
  steel: '#8d939c',
  panel: '#1b1e25',
  mountain: '#4c6280',
  snow: '#e8eef5',
  sand: '#e3cf9a',
  palm: '#2f6b3a',
  neon: ['#ff4fa3', '#39e6ff', '#ffd23f', '#9b6bff'],
  sunflower: '#f2c230',
  silo: '#c9c3b5',
  pond: '#3b7fa6',
  cloud: 'rgba(255,255,255,.75)',
  star: 'rgba(255,255,255,.7)',
};

/** A fixed pseudo-random number from an integer, for repeatable skylines. */
function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/** Width of one repeat of the skyline, px. */
const SPAN = 640;
const tiles = new Map<string, HTMLCanvasElement>();

/** A cached drawing, painted once at the screen's pixel ratio and reused every frame. */
function tile(
  key: string,
  w: number,
  h: number,
  dpr: number,
  paint: (g: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const k = `${key}|${w}|${h}|${dpr}`;
  const hit = tiles.get(k);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr);
  c.height = Math.ceil(h * dpr);
  const g = c.getContext('2d');
  if (g) {
    g.scale(dpr, dpr);
    paint(g);
  }
  tiles.set(k, c);
  return c;
}

/** Draws a tile repeated across the screen, slid by `scroll`, with its bottom on `y`. */
function repeat(
  ctx: CanvasRenderingContext2D,
  c: HTMLCanvasElement,
  w: number,
  h: number,
  W: number,
  y: number,
  scroll: number,
): void {
  const off = ((scroll % w) + w) % w;
  for (let x = -W - w + off; x < W * 2 + w; x += w) ctx.drawImage(c, x, y - h, w, h);
}

/**
 * Sky extras, the skyline, the stands and the light towers, across the
 * horizon. `scroll` slides them as the car turns. The skyline and the stands
 * are painted once into tiles, so a frame is a few image draws.
 */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  set: SceneSet,
  W: number,
  HY: number,
  scroll: number,
  dpr: number,
): void {
  if (set.stars) {
    ctx.fillStyle = ART.star;
    for (let i = 0; i < 60; i++) {
      const x = ((hash(i) * W * 3 + scroll * 0.2) % (W * 3)) - W;
      const y = HY * 0.75 * hash(i + 99) - 40;
      const big = hash(i + 7) > 0.8 ? 2 : 1;
      ctx.fillRect(x, y, big, big);
    }
  }
  if (set.clouds) {
    ctx.fillStyle = ART.cloud;
    const span = W * 2 + 400;
    for (let i = 0; i < 6; i++) {
      const x = ((((hash(i + 3) * span + scroll * 0.3) % span) + span) % span) - W * 0.5 - 200;
      const y = HY * (0.15 + hash(i + 11) * 0.45) - 30;
      const w = 60 + hash(i + 5) * 90;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 14, 7);
      ctx.roundRect(x + w * 0.2, y - 9, w * 0.45, 14, 7);
      ctx.fill();
    }
  }
  const h = set.standH;
  if (set.horizon !== 'flat') {
    // The skyline runs down behind the stands, so it fills the gaps between blocks.
    const lift = h * 0.4;
    const sh = 80 + lift;
    const sky = tile(`sky|${set.horizon}|${set.light}|${set.lit}|${lift}`, SPAN, sh, dpr, (g) =>
      skyline(g, set, sh, lift),
    );
    repeat(ctx, sky, SPAN, sh, W, HY - h * 0.6, scroll * 0.5);
  }

  // Stands, then a light tower beside each block.
  ctx.fillStyle = set.standsBase;
  ctx.fillRect(-W, HY - h * 0.6, W * 3, h * 0.6);
  const st = tile(
    `stands|${set.stands}|${set.seats}|${h}|${set.standW}|${set.rows}|${set.suites}|${set.lit}`,
    set.standStep,
    h,
    dpr,
    (g) => stands(g, set),
  );
  repeat(ctx, st, set.standStep, h, W, HY, scroll);
  const step = set.standStep;
  const off = ((scroll % step) + step) % step;
  for (let x0 = -W - step; x0 < W * 2 + step; x0 += step) {
    const px = x0 + off + set.standW + (step - set.standW) / 2 - 2;
    ctx.fillStyle = SCENE.pole;
    ctx.fillRect(px, HY - h - 38, 4, h + 38);
    ctx.fillStyle = set.lamp;
    ctx.fillRect(px - 10, HY - h - 44, 24, 8);
    if (set.lit) {
      ctx.fillStyle = set.lampGlow;
      ctx.beginPath();
      ctx.moveTo(px - 10, HY - h - 36);
      ctx.lineTo(px + 14, HY - h - 36);
      ctx.lineTo(px + 60, HY);
      ctx.lineTo(px - 56, HY);
      ctx.fill();
    }
  }
}

/** One block of stands with its crowd, at the left of a tile `standStep` wide. */
function stands(g: CanvasRenderingContext2D, set: SceneSet): void {
  const h = set.standH;
  g.fillStyle = set.stands;
  g.fillRect(0, 0, set.standW, h);
  g.fillStyle = set.seats;
  const top = set.suites ? 12 : 4;
  const rowH = (h - (set.suites ? 14 : 6)) / set.rows;
  const cols = Math.floor((set.standW - 8) / 8);
  for (let r = 0; r < set.rows; r++)
    for (let c = 0; c < cols; c++)
      if ((c * 7 + r * 3) % 5) g.fillRect(4 + c * 8, top + r * rowH, 3, 3);
  if (set.suites) {
    g.fillStyle = SCENE.carGlass;
    g.fillRect(0, 0, set.standW, 8);
    g.fillStyle = set.lit ? set.lamp : ART.steel;
    for (let c = 0; c + 10 < set.standW; c += 14) g.fillRect(c + 3, 3, 7, 2);
  }
}

/** One repeat of the skyline, `SPAN` wide, standing on the bottom of a tile `h` high. */
function skyline(g: CanvasRenderingContext2D, set: SceneSet, h: number, lift: number): void {
  const k = set.light;
  const top = h - lift;
  switch (set.horizon) {
    case 'flat':
      return;
    case 'water':
      g.fillStyle = shade(ART.water, k);
      g.fillRect(0, top - 6, SPAN, h - top + 6);
      return;
    case 'hills':
    case 'pines':
    case 'mesas': {
      const mesas = set.horizon === 'mesas';
      g.fillStyle = shade(mesas ? ART.mesa : ART.hill, k);
      g.beginPath();
      g.moveTo(-40, h);
      for (let i = -1; i <= SPAN / 40; i++) {
        const j = (i + 16) % 16;
        const x = i * 40;
        const hgt = mesas
          ? hash(j) > 0.55
            ? 26 + hash(j + 1) * 18
            : 4
          : 10 + Math.sin(j * 0.8) * 6 + hash(j) * 10;
        if (mesas) {
          g.lineTo(x, top - hgt);
          g.lineTo(x + 40, top - hgt);
        } else {
          g.lineTo(x + 20, top - hgt);
        }
      }
      g.lineTo(SPAN + 40, h);
      g.closePath();
      g.fill();
      if (set.horizon === 'pines') {
        g.fillStyle = shade(ART.pine, k);
        for (let i = 0; i < SPAN / 16; i++) {
          const hgt = 12 + hash(i) * 14;
          const px = i * 16;
          g.beginPath();
          g.moveTo(px + 1, top + 2);
          g.lineTo(px + 8, top - hgt);
          g.lineTo(px + 15, top + 2);
          g.fill();
        }
      }
      return;
    }
    case 'mountains': {
      for (let i = -1; i <= SPAN / 80; i++) {
        const j = (i + 8) % 8;
        const x = i * 80 + hash(j + 4) * 20;
        const hgt = 34 + hash(j) * 30;
        const half = 46 + hash(j + 2) * 16;
        g.fillStyle = shade(ART.mountain, k);
        g.beginPath();
        g.moveTo(x - half, h);
        g.lineTo(x, top - hgt);
        g.lineTo(x + half, h);
        g.fill();
        g.fillStyle = shade(ART.snow, Math.max(0.55, k));
        g.beginPath();
        g.moveTo(x - half * 0.22, top - hgt * 0.78);
        g.lineTo(x, top - hgt);
        g.lineTo(x + half * 0.22, top - hgt * 0.78);
        g.fill();
      }
      g.fillStyle = shade(ART.hill, k);
      g.fillRect(0, top - 6, SPAN, h - top + 6);
      return;
    }
    case 'woods': {
      for (let row = 0; row < 2; row++) {
        g.fillStyle = shade(row ? ART.pine : ART.hill, k * (row ? 1 : 0.85));
        for (let i = 0; i < SPAN / 12; i++) {
          const hgt = (row ? 22 : 30) + hash(i + row * 50) * 18;
          const px = i * 12 + row * 6;
          g.beginPath();
          g.moveTo(px - 2, top + 2);
          g.lineTo(px + 6, top - hgt);
          g.lineTo(px + 14, top + 2);
          g.fill();
        }
      }
      return;
    }
    case 'palms': {
      g.fillStyle = shade(ART.water, k);
      g.fillRect(0, top - 6, SPAN, h - top + 6);
      g.fillStyle = shade(ART.sand, k);
      g.fillRect(0, top - 2, SPAN, h - top + 2);
      for (let i = 0; i < SPAN / 70; i++) {
        const px = i * 70 + hash(i) * 30;
        const hgt = 26 + hash(i + 9) * 16;
        g.strokeStyle = shade(ART.trunk, k);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(px, top);
        g.quadraticCurveTo(px + 4, top - hgt / 2, px + 2, top - hgt);
        g.stroke();
        g.fillStyle = shade(ART.palm, k);
        for (const a of [-2.6, -2, -1.1, -0.5]) {
          g.beginPath();
          g.ellipse(
            px + 2 + Math.cos(a) * 7,
            top - hgt + Math.sin(a) * 2 + 3,
            8,
            2.2,
            a + Math.PI / 2 + 1.2,
            0,
            Math.PI * 2,
          );
          g.fill();
        }
      }
      return;
    }
    case 'neon': {
      g.fillStyle = shade(ART.mesa, k * 0.8);
      g.beginPath();
      g.moveTo(-40, h);
      for (let i = -1; i <= SPAN / 40; i++) g.lineTo(i * 40 + 20, top - 18 - hash(i + 20) * 22);
      g.lineTo(SPAN + 40, h);
      g.closePath();
      g.fill();
      for (let i = 0; i < SPAN / 46; i++) {
        const hgt = 16 + hash(i + 7) * 40;
        const bw = 18 + hash(i + 3) * 10;
        const px = i * 46 + 10;
        g.fillStyle = shade(ART.city, Math.max(0.6, k));
        g.fillRect(px, top - hgt, bw, h - top + hgt);
        const neon = ART.neon[i % ART.neon.length] ?? ART.window;
        g.fillStyle = neon;
        g.fillRect(px + 2, top - hgt + 3, bw - 4, 2);
        for (let wy = top - hgt + 9; wy < top - 4; wy += 6)
          for (let wx = 3; wx < bw - 4; wx += 6)
            if (hash(i * 31 + wx * 7 + wy) > 0.6) g.fillRect(px + wx, wy, 2, 2);
      }
      return;
    }
    case 'fields': {
      for (let i = 0; i < SPAN / 160; i++) {
        const px = i * 160 + 40 + hash(i) * 60;
        g.fillStyle = shade(ART.silo, k);
        g.fillRect(px, top - 22, 10, 22);
        g.beginPath();
        g.arc(px + 5, top - 22, 5, Math.PI, 0);
        g.fill();
      }
      g.fillStyle = shade(ART.hill, k);
      g.fillRect(0, top - 4, SPAN, h - top + 4);
      g.fillStyle = shade(ART.sunflower, k);
      for (let i = 0; i < SPAN / 5; i++)
        g.fillRect((i * 5 + hash(i) * 3) | 0, top - 5 + ((hash(i + 3) * 3) | 0), 2, 2);
      return;
    }
    case 'city': {
      for (let i = 0; i < SPAN / 32; i++) {
        const hgt = 20 + hash(i) * 46;
        const bw = 22 + hash(i + 3) * 8;
        const px = i * 32;
        g.fillStyle = shade(ART.city, Math.max(0.6, k));
        g.fillRect(px, top - hgt, bw, h - top + hgt);
        if (set.lit) {
          g.fillStyle = ART.window;
          for (let wy = top - hgt + 4; wy < top - 4; wy += 6)
            for (let wx = 3; wx < bw - 4; wx += 6)
              if (hash(i * 31 + wx * 7 + wy) > 0.55) g.fillRect(px + wx, wy, 2, 2);
        }
      }
      return;
    }
  }
}

/**
 * One infield prop standing at screen point (X, Y): `u` is screen px per track
 * unit across, `v` per track unit up. `i` picks the colors.
 */
export function drawProp(
  ctx: CanvasRenderingContext2D,
  set: SceneSet,
  prop: Prop,
  X: number,
  Y: number,
  u: number,
  v: number,
  i: number,
): void {
  const k = set.light;
  const ink = SCENE.carInk;
  const lw = Math.max(1, u * 0.35);
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    if (u > 0.6) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.strokeRect(x, y, w, h);
    }
  };
  switch (prop) {
    case 'tree': {
      box(X - 0.8 * u, Y - 5 * v, 1.6 * u, 5 * v, shade(ART.trunk, k));
      ctx.fillStyle = shade(ART.leaf, k * (0.9 + (i % 3) * 0.08));
      ctx.beginPath();
      ctx.ellipse(X, Y - 10 * v, 5 * u, 6 * v, 0, 0, Math.PI * 2);
      ctx.fill();
      if (u > 0.6) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      return;
    }
    case 'hauler': {
      const col = ART.haulers[i % ART.haulers.length] ?? ART.steel;
      box(X - 4 * u, Y - 10 * v, 8 * u, 9 * v, shade(col, k));
      box(X - 4 * u, Y - 4 * v, 8 * u, 1.4 * v, shade(col, k * 0.6));
      box(X - 3.2 * u, Y - 1 * v, 1.6 * u, 1 * v, SCENE.tire);
      box(X + 1.6 * u, Y - 1 * v, 1.6 * u, 1 * v, SCENE.tire);
      return;
    }
    case 'billboard': {
      const col = ART.boards[i % ART.boards.length] ?? ART.steel;
      box(X - 4 * u, Y - 6 * v, 0.8 * u, 6 * v, shade(ART.steel, k));
      box(X + 3.2 * u, Y - 6 * v, 0.8 * u, 6 * v, shade(ART.steel, k));
      box(X - 7 * u, Y - 13 * v, 14 * u, 7 * v, shade(col, k));
      ctx.fillStyle = shade(ART.panel, 1);
      ctx.fillRect(X - 5.5 * u, Y - 10.6 * v, 11 * u, 2.2 * v);
      return;
    }
    case 'palm': {
      ctx.strokeStyle = shade(ART.trunk, k);
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.quadraticCurveTo(X + 2 * u, Y - 8 * v, X + u, Y - 16 * v);
      ctx.stroke();
      ctx.fillStyle = shade(ART.palm, k);
      for (const a of [-2.7, -2.1, -1.2, -0.5]) {
        ctx.beginPath();
        ctx.ellipse(
          X + u + Math.cos(a) * 4 * u,
          Y - 15 * v + Math.sin(a) * v,
          5 * u,
          1.3 * v,
          a + 2.8,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      return;
    }
    case 'pond': {
      ctx.fillStyle = shade(ART.pond, k);
      ctx.beginPath();
      ctx.ellipse(X - 6 * u, Y, 14 * u, 2.2 * v, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'tower': {
      box(X - 2.2 * u, Y - 24 * v, 4.4 * u, 24 * v, shade(ART.panel, 1.3));
      ctx.fillStyle = set.lit ? ART.window : shade(ART.steel, 1.2);
      for (let r = 0; r < 6; r++)
        ctx.fillRect(X - 1.4 * u, Y - (22 - r * 3.4) * v, 2.8 * u, 1.4 * v);
      return;
    }
  }
}
