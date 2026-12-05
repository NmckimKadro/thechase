/**
 * Stock car art: chunky cars with a thick ink outline and flat sponsor paint.
 *
 * Each car is painted once per livery and viewing angle into a cached sprite,
 * then scaled to the car's projected width at the rear bumper. The angle comes
 * from how far round you can see the car (lane offset and turns), so cars
 * beside you and in the corners show their side and door number.
 *
 * Pure drawing: reads the car's place and livery, never writes sim state.
 */
import { tuning } from '../sim';
import type { PaintPattern } from '../data/paint';
import type { SponsorMark } from '../data/roster';
import { font } from '../ui/tokens';
import { SCENE, shade } from './palette';

export interface Livery {
  primary: string;
  secondary: string;
  mark: SponsorMark;
  /** Number and mark color; the body color when unset. */
  accent?: string;
  /** How the second color sits on the body; a center stripe when unset. */
  pattern?: PaintPattern;
}

export interface Projected {
  X: number;
  Y: number;
  s: number;
}

/** Projects a point: distance along the track, lateral offset, height. */
export type Project = (s: number, lat: number, h: number) => Projected | null;

export interface CarArt {
  s: number;
  lat: number;
  livery: Livery;
  num: string;
  damage: number;
}

type XY = [number, number];

/**
 * Proportions. x is in sprite units across the car (the rear bumper is 100
 * wide, centered on 0); z (forward from the rear bumper) and h (up) are in
 * track units, so the footprint always matches the sim's car.
 */
const SHAPE = {
  sill: 0.55, // bottom of the body
  deck: 1.95, // top of the rear deck
  roof: 3.4,
  deckW: 45, // deck half width: the body narrows a little toward the top
  deckLen: 2.9, // rear bumper to the bottom of the rear window
  glassLen: 1.6, // rear window run
  roofLen: 3.4,
  cabinB: 41, // cabin half width at the beltline
  cabinT: 35, // cabin half width at the roof
  spoiler: 0.7, // spoiler blade height
  tire: 1.35,
  tireW: 21, // tire width, sprite units
  radius: 4, // corner rounding, sprite units
  outline: 2.4, // ink outline width, sprite units
} as const;

/** Sprite units per track unit, across the car. */
const UNIT = 100 / tuning.CAR_WIDTH;
/** The ground line under the rear bumper, in sprite units from the top. */
const GROUND = 92;
/** The view the art is drawn from: a little above and behind, with some perspective. */
const ELEV_H = 0.95 * UNIT;
const ELEV_Z = 0.31 * UNIT;
const PERSP = 60;
/** Sprite pixels per sprite unit: about twice the player's car on a phone. */
const RES = 1.5;
/** How far round you can see a car: the front's sideways shift, in sprite units. */
const YAW_STEP = 8;
const YAW_MAX = 48;
/** Below this many screen pixels across, a car is drawn as a plain block. */
const BLOCK_BELOW = 7;
const INK = SCENE.carInk;
const GLASS = SCENE.carGlass;
const GLARE = SCENE.carGlare;

interface Sprite {
  canvas: HTMLCanvasElement;
  /** Sprite units from the canvas's left edge to the car's center line (negative). */
  x0: number;
}

const sprites = new Map<string, Sprite>();

function spriteFor(lv: Livery, num: string, S: number): Sprite {
  const key = `${lv.primary}|${lv.secondary}|${lv.accent ?? ''}|${lv.pattern ?? ''}|${lv.mark}|${num}|${S}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const ff = PERSP / (PERSP + tuning.CAR_LENGTH);
  const xmin = Math.min(-50, -50 * ff + S) - 8;
  const xmax = Math.max(50, 50 * ff + S) + 8;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((xmax - xmin) * RES);
  canvas.height = Math.ceil((GROUND + 3) * RES);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas not available');
  g.setTransform(RES, 0, 0, RES, -xmin * RES, 0);
  paint(g, lv, num, S);
  const sprite = { canvas, x0: xmin };
  sprites.set(key, sprite);
  return sprite;
}

/** A polygon path with its corners rounded (never more than the sides allow). */
function roundedPath(g: CanvasRenderingContext2D, pts: XY[], r: number) {
  g.beginPath();
  const n = pts.length;
  const last = pts[n - 1];
  const first = pts[0];
  if (!last || !first) return;
  if (r <= 0) {
    g.moveTo(first[0], first[1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  } else {
    g.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
    for (let i = 0; i < n; i++) {
      const prev = pts[(i + n - 1) % n] ?? first;
      const p = pts[i] ?? first;
      const next = pts[(i + 1) % n] ?? first;
      const len = Math.min(
        Math.hypot(next[0] - p[0], next[1] - p[1]),
        Math.hypot(p[0] - prev[0], p[1] - prev[1]),
      );
      g.arcTo(p[0], p[1], next[0], next[1], Math.min(r, len * 0.45));
    }
  }
  g.closePath();
}

/** Paints one car into a sprite, far parts first. */
function paint(g: CanvasRenderingContext2D, lv: Livery, num: string, S: number) {
  const sh = SHAPE;
  const L = tuning.CAR_LENGTH;
  const P = (x: number, z: number, h: number): XY => {
    const f = PERSP / (PERSP + z);
    return [x * f + (S * z) / L, GROUND - (h * ELEV_H + z * ELEV_Z) * f];
  };
  const col = lv.primary;
  const ink = lv.accent ?? col;
  const pattern = lv.pattern ?? 'stripe';
  const c = {
    top: shade(col, 1.14),
    side: shade(col, 0.74),
    deep: shade(col, 0.46),
  };
  const face = (pts: XY[], fill: string, stroke = true, r: number = sh.radius) => {
    roundedPath(g, pts, r);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = INK;
      g.lineWidth = sh.outline;
      g.lineJoin = 'round';
      g.stroke();
    }
  };
  /** A flat quad from z0 to z1, with half widths w0 and w1 at heights h0 and h1. */
  const deckQuad = (z0: number, w0: number, h0: number, z1: number, w1: number, h1: number) => [
    P(-w0, z0, h0),
    P(w0, z0, h0),
    P(w1, z1, h1),
    P(-w1, z1, h1),
  ];

  const z1 = sh.deckLen;
  const z2 = z1 + sh.glassLen;
  const z3 = z2 + sh.roofLen;
  const z4 = z3 + 2.0; // bottom of the windshield
  const axles = [2.7, L - 2.9];

  // Soft shadow on the track.
  g.fillStyle = SCENE.shadow;
  roundedPath(g, [P(-56, -0.4, 0), P(56, -0.4, 0), P(56, L + 0.3, 0), P(-56, L + 0.3, 0)], 6);
  g.fill();

  // The side you can see, when the car is off to one side or in a turn.
  const sg = Math.sign(S);
  if (Math.abs(S) >= YAW_STEP) {
    const sx = sg * 50;
    const sd = sg * sh.deckW;
    // Hood, beyond the cabin.
    face(deckQuad(z4, sh.deckW, sh.deck, L, sh.deckW, sh.deck * 0.82), c.top, true, 1);
    face(
      [P(sx, 0, sh.sill), P(sx, L, sh.sill), P(sd, L, sh.deck * 0.82), P(sd, 0, sh.deck)],
      c.side,
    );
    // Stripe along the side (a wider band under a trim-color roof).
    if (pattern !== 'plain') {
      const sb = sh.sill + (sh.deck - sh.sill) * 0.18;
      const st = sh.sill + (sh.deck - sh.sill) * (pattern === 'roof' ? 0.5 : 0.36);
      face(
        [P(sx, 0, sb), P(sx, L, sb * 0.9), P(sx, L, st * 0.92), P(sx, 0, st)],
        shade(lv.secondary, 0.8),
        false,
        0,
      );
    }
    // Door number, once there's enough side to read it.
    if (Math.abs(S) >= 2 * YAW_STEP) {
      const zc = (z1 + z4) / 2;
      const hc = (sh.sill + sh.deck) / 2 + 0.1;
      const o = P(sx * 0.99, zc, hc);
      const a = P(sx * 0.99, zc + 1, hc);
      const b = P(sx * 0.99, zc, hc + 1);
      g.save();
      g.transform(a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]);
      g.scale(1, -1);
      g.fillStyle = shade(lv.secondary, 0.92);
      g.beginPath();
      g.ellipse(0, 0, 2.1, 0.62, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ink;
      g.font = `1.1px ${font.display}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(num, 0, 0.05);
      g.restore();
    }
    // Tires in their arches.
    for (const z of axles) {
      face(
        [
          P(sx, z - 1.75, sh.sill),
          P(sx, z + 1.75, sh.sill),
          P(sx, z + 1.4, sh.tire + 0.2),
          P(sx, z - 1.4, sh.tire + 0.2),
        ],
        c.deep,
        false,
        2,
      );
      face(
        [
          P(sx * 0.99, z - 1.35, 0),
          P(sx * 0.99, z + 1.35, 0),
          P(sx * 0.99, z + 1.35, sh.tire),
          P(sx * 0.99, z - 1.35, sh.tire),
        ],
        SCENE.tire,
        true,
        sh.radius * 0.6,
      );
    }
    // Cabin side and its window.
    const cb = sg * sh.cabinB;
    const ct = sg * sh.cabinT;
    face(
      [P(cb, z1, sh.deck), P(cb, z4, sh.deck), P(ct, z3, sh.roof), P(ct, z2, sh.roof)],
      pattern === 'roof' ? shade(lv.secondary, 0.74) : c.side,
    );
    face(
      [
        P(cb, z1 + 0.7, sh.deck + 0.2),
        P(cb, z4 - 0.6, sh.deck + 0.2),
        P(ct, z3 - 0.3, sh.roof - 0.22),
        P(ct, z2 + 0.3, sh.roof - 0.22),
      ],
      GLASS,
      false,
      1,
    );
  }

  // Rear deck with the pattern's stripes up the middle.
  const sw = 0.26;
  /** Stripes from the pattern: [center, half width] as fractions of the half width. */
  const stripes: [number, number][] =
    pattern === 'stripe'
      ? [[0, sw]]
      : pattern === 'twin'
        ? [
            [-0.3, 0.1],
            [0.3, 0.1],
          ]
        : [];
  const stripe = (z0: number, w0: number, h0: number, z5: number, w1: number, h1: number) => {
    for (const [m, k] of stripes) {
      face(
        [
          P((m - k) * w0, z0, h0),
          P((m + k) * w0, z0, h0),
          P((m + k) * w1, z5, h1),
          P((m - k) * w1, z5, h1),
        ],
        lv.secondary,
        false,
        0,
      );
    }
  };
  face(deckQuad(0, sh.deckW, sh.deck, z1, sh.deckW, sh.deck), c.top);
  stripe(0, sh.deckW, sh.deck, z1, sh.cabinB, sh.deck);

  // Rear window with a streak of glare, then the roof.
  face(deckQuad(z1, sh.cabinB, sh.deck, z2, sh.cabinT, sh.roof), GLASS);
  face(
    [
      P(-sh.cabinB * 0.62, z1, sh.deck + 0.02),
      P(-sh.cabinB * 0.36, z1, sh.deck + 0.02),
      P(sh.cabinT * 0.05, z2, sh.roof),
      P(-sh.cabinT * 0.22, z2, sh.roof),
    ],
    GLARE,
    false,
    0,
  );
  face(
    deckQuad(z2, sh.cabinT, sh.roof, z3, sh.cabinT, sh.roof),
    pattern === 'roof' ? shade(lv.secondary, 1.06) : c.top,
  );
  stripe(z2, sh.cabinT, sh.roof, z3, sh.cabinT, sh.roof);

  // Rear tires either side of the diffuser.
  for (const k of [-1, 1]) {
    face(
      [
        P(k * 49, 0.9, 0),
        P(k * (49 - sh.tireW), 0.9, 0),
        P(k * (49 - sh.tireW), 0.9, sh.tire),
        P(k * 49, 0.9, sh.tire),
      ],
      SCENE.tire,
      true,
      sh.radius * 0.6,
    );
  }
  const dx = 49 - sh.tireW;
  face(
    [P(-dx, 0.3, 0.12), P(dx, 0.3, 0.12), P(dx, 0.3, sh.sill + 0.05), P(-dx, 0.3, sh.sill + 0.05)],
    SCENE.diffuser,
    false,
    0,
  );

  // Tail panel: paint, then lights, sponsor band and number.
  const yTop = GROUND - sh.deck * ELEV_H;
  const yBot = GROUND - sh.sill * ELEV_H;
  face(
    [P(-50, 0, sh.sill), P(50, 0, sh.sill), P(sh.deckW, 0, sh.deck), P(-sh.deckW, 0, sh.deck)],
    col,
  );
  tailPanel(g, -48, yTop, 96, yBot - yTop, lv, num);

  // Spoiler blade across the rear deck, in the sponsor's second color.
  const zs = 0.15;
  face(
    [
      P(-sh.deckW, zs, sh.deck),
      P(sh.deckW, zs, sh.deck),
      P(sh.deckW, zs, sh.deck + sh.spoiler),
      P(-sh.deckW, zs, sh.deck + sh.spoiler),
    ],
    lv.secondary,
    true,
    sh.radius * 0.4,
  );
}

/** Taillights, the sponsor band with its mark, and the number in the band's corner. */
function tailPanel(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lv: Livery,
  num: string,
) {
  g.fillStyle = SCENE.taillight;
  g.fillRect(x + w * 0.04, y + h * 0.1, w * 0.22, h * 0.2);
  g.fillRect(x + w * 0.74, y + h * 0.1, w * 0.22, h * 0.2);
  const bx = x + w * 0.04;
  const by = y + h * 0.36;
  const bw = w * 0.92;
  const bh = h * 0.42;
  g.fillStyle = lv.secondary;
  g.beginPath();
  g.roundRect(bx, by, bw, bh, bh * 0.3);
  g.fill();
  // Bumper lip.
  g.fillStyle = INK;
  g.fillRect(x - w * 0.02, y + h * 0.84, w * 1.04, h * 0.16);
  const pad = bh * 0.2;
  const ink = lv.accent ?? lv.primary;
  drawMark(g, lv.mark, bx + pad, by + pad, bw * 0.6 - pad * 2, bh - pad * 2, ink);
  g.fillStyle = ink;
  g.font = `${bh * 1.05}px ${font.display}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(num, bx + bw * 0.81, by + bh * 0.55);
}

/**
 * Draws one car: picks the sprite for how far round you can see it, and
 * scales it to the car's projected width at the rear bumper.
 */
export function drawCar(ctx: CanvasRenderingContext2D, car: CarArt, P3: Project): void {
  const hw = tuning.CAR_WIDTH / 2;
  const zr = car.s - tuning.CAR_LENGTH / 2;
  const rl = P3(zr, car.lat - hw, 0);
  const rr = P3(zr, car.lat + hw, 0);
  if (!rl || !rr) return;
  const w = rr.X - rl.X;
  if (w < 1) return;
  const cx = (rl.X + rr.X) / 2;
  if (w < BLOCK_BELOW) {
    // A few pixels across: an outlined block of the sponsor color is all that reads.
    ctx.fillStyle = INK;
    ctx.fillRect(cx - w / 2 - 0.5, rl.Y - w * 0.55 - 0.5, w + 1, w * 0.55 + 1);
    ctx.fillStyle = car.livery.primary;
    ctx.fillRect(cx - w / 2, rl.Y - w * 0.55, w, w * 0.55);
    return;
  }
  const fc = P3(car.s + tuning.CAR_LENGTH / 2, car.lat, 0);
  const raw = fc ? ((fc.X - cx) / w) * 100 : 0;
  const S = Math.max(-YAW_MAX, Math.min(YAW_MAX, Math.round(raw / YAW_STEP) * YAW_STEP));
  const sp = spriteFor(car.livery, car.num, S);
  const u = w / 100;
  ctx.drawImage(
    sp.canvas,
    cx + sp.x0 * u,
    rl.Y - GROUND * u,
    (sp.canvas.width / RES) * u,
    (sp.canvas.height / RES) * u,
  );
  if (car.damage > 0) {
    const top = rl.Y - SHAPE.deck * ELEV_H * u;
    const height = (SHAPE.deck - SHAPE.sill) * ELEV_H * u;
    scuffs(ctx, cx - 48 * u, top, 96 * u, height, car.damage, shade(car.livery.primary, 0.4));
  }
}

// Fixed scuff spots on the rear (x, y as fractions of the face), revealed one
// at a time as damage builds. Purely cosmetic: the sim owns the real damage.
const SCUFFS = [
  [0.08, 0.62],
  [0.78, 0.7],
  [0.3, 0.12],
  [0.62, 0.08],
  [0.02, 0.2],
  [0.86, 0.3],
] as const;

function scuffs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  damage: number,
  col: string,
): void {
  const n = Math.min(SCUFFS.length, Math.ceil(damage / (100 / SCUFFS.length)));
  ctx.fillStyle = col;
  for (const [fx, fy] of SCUFFS.slice(0, n)) {
    ctx.fillRect(x + fx * w, y + fy * h, Math.max(2, w * 0.14), Math.max(1, h * 0.14));
  }
}

function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: SponsorMark,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string,
): void {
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

/**
 * Draws a car into a canvas for the paint editor: the sprite seen from
 * `S` (0 is straight behind, 48 is the most side), centered and scaled to fit.
 */
export function drawPreview(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  livery: Livery,
  num: string,
  S: number,
): void {
  const sp = spriteFor(livery, num, S);
  const sw = sp.canvas.width / RES;
  const sh = sp.canvas.height / RES;
  const u = Math.min(w / sw, h / sh);
  ctx.drawImage(sp.canvas, (w - sw * u) / 2, (h - sh * u) / 2, sw * u, sh * u);
}

/** A sponsor mark on its own, for the paint editor's buttons. */
export function drawMarkIcon(
  ctx: CanvasRenderingContext2D,
  mark: SponsorMark,
  w: number,
  h: number,
  col: string,
): void {
  drawMark(ctx, mark, w * 0.15, h * 0.28, w * 0.7, h * 0.44, col);
}
