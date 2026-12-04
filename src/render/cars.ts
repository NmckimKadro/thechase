/**
 * Stock car art. Draws one car from a projection function, in one of three
 * looks while the art direction is being picked (`?cars=modern|pixel|toy`):
 *
 * - modern: a low, wide stock car with a clear rear spoiler, diffuser, LED tail
 *   bar and soft lighting on each panel.
 * - pixel: the same car drawn flat with a dark outline into a low resolution
 *   buffer, so it reads like a sprite (the renderer does the pixel buffer).
 * - toy: chunky proportions, thick ink outlines, bold flat paint and a big
 *   number on the rear window.
 *
 * Pure drawing: reads the car's place and livery, never sim state.
 */
import { tuning } from '../sim';
import type { SponsorMark } from '../data/roster';
import { font } from '../ui/tokens';
import { SCENE, shade } from './palette';

export type CarStyle = 'classic' | 'modern' | 'pixel' | 'toy';
export const CAR_STYLES: readonly CarStyle[] = ['modern', 'pixel', 'toy', 'classic'];

export interface Livery {
  primary: string;
  secondary: string;
  mark: SponsorMark;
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

type Look = Exclude<CarStyle, 'classic'>;
type XY = [number, number];

/**
 * Proportions per look. x is in sprite units across the car (the rear bumper is
 * 100 wide, centered on 0); z (forward from the rear bumper) and h (up) are in
 * track units, so the footprint always matches the sim's car.
 */
interface Shape {
  sill: number; // bottom of the body
  deck: number; // top of the rear deck
  roof: number;
  deckW: number; // deck half width: the body narrows a little toward the top
  deckLen: number; // rear bumper to the bottom of the rear window
  glassLen: number; // rear window run
  roofLen: number;
  cabinB: number; // cabin half width at the beltline
  cabinT: number; // cabin half width at the roof
  spoiler: number; // spoiler blade height
  tire: number; // tire height
  tireW: number; // tire width, sprite units
  radius: number; // corner rounding, sprite units
  outline: number; // ink outline width, sprite units (0 = none)
}

const SHAPES: Record<Look, Shape> = {
  modern: {
    sill: 0.42,
    deck: 1.7,
    roof: 3.1,
    deckW: 46,
    deckLen: 3.1,
    glassLen: 1.9,
    roofLen: 3.2,
    cabinB: 40,
    cabinT: 33,
    spoiler: 0.62,
    tire: 1.0,
    tireW: 17,
    radius: 3,
    outline: 0,
  },
  pixel: {
    sill: 0.45,
    deck: 1.75,
    roof: 3.15,
    deckW: 46,
    deckLen: 3.0,
    glassLen: 1.9,
    roofLen: 3.3,
    cabinB: 40,
    cabinT: 34,
    spoiler: 0.6,
    tire: 1.05,
    tireW: 18,
    radius: 0,
    outline: 0,
  },
  toy: {
    sill: 0.55,
    deck: 1.95,
    roof: 3.4,
    deckW: 45,
    deckLen: 2.9,
    glassLen: 1.6,
    roofLen: 3.4,
    cabinB: 41,
    cabinT: 35,
    spoiler: 0.7,
    tire: 1.35,
    tireW: 21,
    radius: 4,
    outline: 2.4,
  },
};

/** Sprite units per track unit, across the car. */
const UNIT = 100 / tuning.CAR_WIDTH;
/** The ground line under the rear bumper, in sprite units from the top. */
const GROUND = 92;
/** The view the art is drawn from: a little above and behind, with some perspective. */
const ELEV_H = 0.95 * UNIT;
const ELEV_Z = 0.31 * UNIT;
const PERSP = 60;
/** Sprite pixels per sprite unit. The pixel look is drawn small and scaled up crisp. */
const RES: Record<Look, number> = { modern: 1.5, pixel: 0.5, toy: 1.5 };
/** How far round you can see a car: the front's sideways shift, in sprite units. */
const YAW_STEP = 8;
const YAW_MAX = 48;
const INK = '#121317';
const GLASS_TOP = '#5d6c88';
const GLASS_BOTTOM = '#161c29';

interface Sprite {
  canvas: HTMLCanvasElement;
  /** Sprite units from the canvas's left edge to the car's center line. */
  x0: number;
  res: number;
}

const sprites = new Map<string, Sprite>();

function spriteFor(look: Look, lv: Livery, num: string, S: number): Sprite {
  const key = `${look}|${lv.primary}|${lv.secondary}|${lv.mark}|${num}|${S}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const L = tuning.CAR_LENGTH;
  const ff = PERSP / (PERSP + L);
  const xmin = Math.min(-50, -50 * ff + S) - 8;
  const xmax = Math.max(50, 50 * ff + S) + 8;
  const res = RES[look];
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((xmax - xmin) * res);
  canvas.height = Math.ceil((GROUND + 3) * res);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas not available');
  g.setTransform(res, 0, 0, res, -xmin * res, 0);
  paint(g, look, lv, num, S, look !== 'pixel');
  if (look === 'pixel') pixelate(g, canvas, lv, num, -xmin * res, res, S);
  const sprite = { canvas, x0: xmin, res };
  sprites.set(key, sprite);
  return sprite;
}

function roundedPath(g: CanvasRenderingContext2D, pts: XY[], r: number) {
  g.beginPath();
  const n = pts.length;
  const last = pts[n - 1];
  const first = pts[0];
  if (!last || !first) return;
  if (r <= 0) {
    g.moveTo(first[0], first[1]);
    for (let i = 1; i < n; i++) {
      const p = pts[i];
      if (p) g.lineTo(p[0], p[1]);
    }
  } else {
    g.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      if (!p || !q) continue;
      const len = Math.min(
        Math.hypot(q[0] - p[0], q[1] - p[1]),
        Math.hypot(
          p[0] - (pts[(i + n - 1) % n]?.[0] ?? p[0]),
          p[1] - (pts[(i + n - 1) % n]?.[1] ?? p[1]),
        ),
      );
      g.arcTo(p[0], p[1], q[0], q[1], Math.min(r, len * 0.45));
    }
  }
  g.closePath();
}

/** Paints one car into a sprite, far parts first. */
function paint(
  g: CanvasRenderingContext2D,
  look: Look,
  lv: Livery,
  num: string,
  S: number,
  shadow: boolean,
) {
  const sh = SHAPES[look];
  const L = tuning.CAR_LENGTH;
  const P = (x: number, z: number, h: number): XY => {
    const f = PERSP / (PERSP + z);
    return [x * f + (S * z) / L, GROUND - (h * ELEV_H + z * ELEV_Z) * f];
  };
  const col = lv.primary;
  const c = {
    top: shade(col, 1.14),
    rear: col,
    side: shade(col, 0.74),
    deep: shade(col, 0.46),
    ink: look === 'toy' ? INK : shade(col, 0.3),
  };
  const face = (pts: XY[], fill: string | CanvasGradient, stroke = true, r = sh.radius) => {
    roundedPath(g, pts, r);
    g.fillStyle = fill;
    g.fill();
    if (stroke && sh.outline > 0) {
      g.strokeStyle = c.ink;
      g.lineWidth = sh.outline;
      g.lineJoin = 'round';
      g.stroke();
    }
  };
  const glass = (y0: number, y1: number): string | CanvasGradient => {
    if (look === 'pixel') return '#27304a';
    if (look === 'toy') return '#2e3d5c';
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, GLASS_TOP);
    gr.addColorStop(1, GLASS_BOTTOM);
    return gr;
  };

  const z1 = sh.deckLen;
  const z2 = z1 + sh.glassLen;
  const z3 = z2 + sh.roofLen;
  const z4 = z3 + 2.0; // bottom of the windshield
  const zt: [number, number] = [2.7, L - 2.9]; // axles

  if (shadow) {
    g.fillStyle = SCENE.shadow;
    roundedPath(g, [P(-56, -0.4, 0), P(56, -0.4, 0), P(56, L + 0.3, 0), P(-56, L + 0.3, 0)], 6);
    g.fill();
  }

  // The side you can see, when the car is off to one side or in a turn.
  const sg = Math.sign(S);
  if (Math.abs(S) >= YAW_STEP) {
    const sx = sg * 50;
    const sd = sg * sh.deckW;
    face(
      [
        P(-sh.deckW, z4, sh.deck),
        P(sh.deckW, z4, sh.deck),
        P(sh.deckW, L, sh.deck * 0.82),
        P(-sh.deckW, L, sh.deck * 0.82),
      ],
      c.top,
      true,
      1,
    );
    face(
      [P(sx, 0, sh.sill), P(sx, L, sh.sill), P(sd, L, sh.deck * 0.82), P(sd, 0, sh.deck)],
      c.side,
    );
    // Stripe along the side, and the door number.
    const sb = sh.sill + (sh.deck - sh.sill) * 0.18;
    const st = sh.sill + (sh.deck - sh.sill) * 0.36;
    face(
      [P(sx, 0, sb), P(sx, L, sb * 0.9), P(sx, L, st * 0.92), P(sx, 0, st)],
      shade(lv.secondary, 0.8),
      false,
      0,
    );
    if (look !== 'pixel' && Math.abs(S) >= 2 * YAW_STEP) {
      const zc = (zt[0] + zt[1]) / 2;
      const o = P(sx * 0.99, zc, (sh.sill + sh.deck) / 2 + 0.1);
      const a = P(sx * 0.99, zc + 1, (sh.sill + sh.deck) / 2 + 0.1);
      const b = P(sx * 0.99, zc, (sh.sill + sh.deck) / 2 + 1.1);
      g.save();
      g.transform(a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]);
      g.fillStyle = shade(lv.secondary, 0.92);
      g.beginPath();
      g.ellipse(0, 0, 2.1, 0.62, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = col;
      g.font = `1px ${font.display}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.scale(1, -1);
      g.font = `1.1px ${font.display}`;
      g.fillText(num, 0, 0.05);
      g.restore();
    }
    for (const z of zt) {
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
    face([P(cb, z1, sh.deck), P(cb, z4, sh.deck), P(ct, z3, sh.roof), P(ct, z2, sh.roof)], c.side);
    const gl0 = P(ct, z2, sh.roof);
    face(
      [
        P(cb, z1 + 0.7, sh.deck + 0.2),
        P(cb, z4 - 0.6, sh.deck + 0.2),
        P(ct, z3 - 0.3, sh.roof - 0.22),
        P(ct, z2 + 0.3, sh.roof - 0.22),
      ],
      glass(gl0[1], P(cb, z1, sh.deck)[1]),
      false,
      1,
    );
  }

  // Rear deck with the sponsor stripe up the middle.
  face(
    [
      P(-sh.deckW, 0, sh.deck),
      P(sh.deckW, 0, sh.deck),
      P(sh.deckW, z1, sh.deck),
      P(-sh.deckW, z1, sh.deck),
    ],
    c.top,
  );
  const sw = 0.26;
  face(
    [
      P(-sh.deckW * sw, 0, sh.deck),
      P(sh.deckW * sw, 0, sh.deck),
      P(sh.cabinB * sw, z1, sh.deck),
      P(-sh.cabinB * sw, z1, sh.deck),
    ],
    lv.secondary,
    false,
    0,
  );

  // Rear window, then the roof.
  const w0 = P(0, z1, sh.deck);
  const w1 = P(0, z2, sh.roof);
  face(
    [
      P(-sh.cabinB, z1, sh.deck),
      P(sh.cabinB, z1, sh.deck),
      P(sh.cabinT, z2, sh.roof),
      P(-sh.cabinT, z2, sh.roof),
    ],
    glass(w1[1], w0[1]),
  );
  if (look !== 'pixel') {
    // A soft reflection across the glass.
    face(
      [
        P(-sh.cabinB * 0.62, z1, sh.deck + 0.02),
        P(-sh.cabinB * 0.36, z1, sh.deck + 0.02),
        P(sh.cabinT * 0.05, z2, sh.roof),
        P(-sh.cabinT * 0.22, z2, sh.roof),
      ],
      'rgba(255,255,255,.10)',
      false,
      0,
    );
  }
  face(
    [
      P(-sh.cabinT, z2, sh.roof),
      P(sh.cabinT, z2, sh.roof),
      P(sh.cabinT, z3, sh.roof),
      P(-sh.cabinT, z3, sh.roof),
    ],
    c.top,
  );
  face(
    [
      P(-sh.cabinT * sw, z2, sh.roof),
      P(sh.cabinT * sw, z2, sh.roof),
      P(sh.cabinT * sw, z3, sh.roof),
      P(-sh.cabinT * sw, z3, sh.roof),
    ],
    lv.secondary,
    false,
    0,
  );
  if (look === 'modern') {
    // Roof flaps.
    for (const k of [-1, 1]) {
      face(
        [
          P(k * sh.cabinT * 0.5, z2 + 0.5, sh.roof),
          P(k * sh.cabinT * 0.86, z2 + 0.5, sh.roof),
          P(k * sh.cabinT * 0.86, z2 + 1.3, sh.roof),
          P(k * sh.cabinT * 0.5, z2 + 1.3, sh.roof),
        ],
        c.deep,
        false,
        0.5,
      );
    }
  }

  // Rear tires either side of the diffuser.
  const zr = 0.9;
  for (const k of [-1, 1]) {
    face(
      [
        P(k * 49, zr, 0),
        P(k * (49 - sh.tireW), zr, 0),
        P(k * (49 - sh.tireW), zr, sh.tire),
        P(k * 49, zr, sh.tire),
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
  g.fillStyle = '#34383e';
  for (let i = -2; i <= 2; i++) {
    const [fx, fy] = P(i * dx * 0.3, 0.2, sh.sill);
    g.fillRect(fx - 0.6, fy, 1.2, (sh.sill - 0.12) * ELEV_H);
  }

  // Tail panel.
  const yTop = GROUND - sh.deck * ELEV_H;
  const yBot = GROUND - sh.sill * ELEV_H;
  let rearFill: string | CanvasGradient = c.rear;
  if (look === 'modern') {
    const gr = g.createLinearGradient(0, yTop, 0, yBot);
    gr.addColorStop(0, shade(col, 1.1));
    gr.addColorStop(0.55, col);
    gr.addColorStop(1, shade(col, 0.8));
    rearFill = gr;
  }
  face(
    [P(-50, 0, sh.sill), P(50, 0, sh.sill), P(sh.deckW, 0, sh.deck), P(-sh.deckW, 0, sh.deck)],
    rearFill,
  );
  tailPanel(g, look, -48, yTop, 96, yBot - yTop, lv, num);
  if (look === 'modern') {
    // Light catching the top edge of the tail.
    g.strokeStyle = 'rgba(255,255,255,.28)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-sh.deckW + 2, yTop + 0.5);
    g.lineTo(sh.deckW - 2, yTop + 0.5);
    g.stroke();
  }

  // Spoiler: a clear blade on the modern car, painted on the others.
  const zs = 0.15;
  const blade: XY[] = [
    P(-sh.deckW, zs, sh.deck),
    P(sh.deckW, zs, sh.deck),
    P(sh.deckW, zs, sh.deck + sh.spoiler),
    P(-sh.deckW, zs, sh.deck + sh.spoiler),
  ];
  if (look === 'modern') {
    face(blade, 'rgba(205,220,235,.24)', false, 0);
    face(
      [
        P(-sh.deckW, zs, sh.deck + sh.spoiler - 0.1),
        P(sh.deckW, zs, sh.deck + sh.spoiler - 0.1),
        P(sh.deckW, zs, sh.deck + sh.spoiler),
        P(-sh.deckW, zs, sh.deck + sh.spoiler),
      ],
      SCENE.spoiler,
      false,
      0,
    );
    for (const k of [-1, 1]) {
      face(
        [
          P(k * sh.deckW, zs, sh.deck),
          P(k * (sh.deckW - 2), zs, sh.deck),
          P(k * (sh.deckW - 2), zs, sh.deck + sh.spoiler),
          P(k * sh.deckW, zs, sh.deck + sh.spoiler),
        ],
        SCENE.spoiler,
        false,
        0,
      );
    }
  } else {
    face(blade, look === 'toy' ? lv.secondary : c.deep, true, sh.radius * 0.4);
  }
}

/** Taillights, the sponsor band with its mark, and the number in the band's corner. */
function tailPanel(
  g: CanvasRenderingContext2D,
  look: Look,
  x: number,
  y: number,
  w: number,
  h: number,
  lv: Livery,
  num: string,
) {
  if (look === 'modern') {
    // A full-width LED bar under the deck lip.
    g.fillStyle = SCENE.taillight;
    g.fillRect(x + w * 0.04, y + h * 0.12, w * 0.92, h * 0.09);
    g.fillStyle = 'rgba(255,90,80,.3)';
    g.fillRect(x + w * 0.04, y + h * 0.21, w * 0.92, h * 0.05);
  } else {
    g.fillStyle = SCENE.taillight;
    g.fillRect(x + w * 0.04, y + h * 0.1, w * 0.22, h * 0.2);
    g.fillRect(x + w * 0.74, y + h * 0.1, w * 0.22, h * 0.2);
  }
  const bx = x + w * 0.04;
  const by = y + h * 0.36;
  const bw = w * 0.92;
  const bh = h * 0.42;
  g.fillStyle = lv.secondary;
  g.beginPath();
  g.roundRect(bx, by, bw, bh, look === 'toy' ? bh * 0.3 : look === 'modern' ? 1 : 0);
  g.fill();
  // Bumper lip.
  g.fillStyle = look === 'toy' ? INK : SCENE.bumper;
  g.fillRect(x - w * 0.02, y + h * 0.84, w * 1.04, h * 0.16);
  const pad = bh * 0.2;
  drawMark(g, lv.mark, bx + pad, by + pad, bw * 0.6 - pad * 2, bh - pad * 2, lv.primary);
  if (look === 'pixel') return; // drawn as pixel digits after the sprite is made
  g.fillStyle = lv.primary;
  g.font = `${bh * 1.05}px ${font.display}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(num, bx + bw * 0.81, by + bh * 0.55);
}

/** 3×5 digits for the pixel look's bumper number. */
const DIGITS = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001111001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001001010010',
  '111101111101111',
  '111101111001111',
];

/** Makes the pixel sprite crisp: solid or clear pixels, an ink outline, pixel digits. */
function pixelate(
  g: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  lv: Livery,
  num: string,
  ox: number,
  res: number,
  S: number,
) {
  const W = canvas.width;
  const H = canvas.height;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = (d[i] ?? 0) >= 110 ? 255 : 0;
  const ink = parseInt(INK.slice(1), 16);
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H && (d[(y * W + x) * 4 + 3] ?? 0) === 255;
  const edge: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))
        edge.push(y * W + x);
    }
  }
  for (const p of edge) {
    d[p * 4] = ink >> 16;
    d[p * 4 + 1] = (ink >> 8) & 255;
    d[p * 4 + 2] = ink & 255;
    d[p * 4 + 3] = 255;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.putImageData(img, 0, 0);
  // Number in the bumper band's right corner.
  const sh = SHAPES.pixel;
  const yTop = GROUND - sh.deck * ELEV_H;
  const h = (sh.deck - sh.sill) * ELEV_H;
  const by = Math.round((yTop + h * 0.36 + (h * 0.42 - 5 / res) / 2) * res);
  let x = Math.round(ox + 36 * res - (num.length * 4 - 1) / 2);
  g.fillStyle = lv.primary;
  for (const ch of num) {
    const bits = DIGITS[Number(ch)];
    if (bits) {
      for (let i = 0; i < 15; i++)
        if (bits[i] === '1') g.fillRect(x + (i % 3), by + Math.floor(i / 3), 1, 1);
    }
    x += 4;
  }
  // A hard shadow under the car, behind everything.
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = SCENE.shadow;
  const top = Math.round((GROUND - 6) * res);
  g.fillRect(
    Math.round(ox + (-54 + Math.min(0, S) * 0.5) * res),
    top,
    Math.round((108 + Math.abs(S) * 0.5) * res),
    Math.round(GROUND * res) - top + 2,
  );
  g.globalCompositeOperation = 'source-over';
}

/**
 * Draws one car: picks the sprite for how far round you can see it, and
 * scales it to the car's projected width at the rear bumper.
 */
export function drawCar(ctx: CanvasRenderingContext2D, look: Look, car: CarArt, P3: Project): void {
  const hw = tuning.CAR_WIDTH / 2;
  const zr = car.s - tuning.CAR_LENGTH / 2;
  const rl = P3(zr, car.lat - hw, 0);
  const rr = P3(zr, car.lat + hw, 0);
  if (!rl || !rr) return;
  const w = rr.X - rl.X;
  if (w < 1) return;
  const cx = (rl.X + rr.X) / 2;
  if (w < 7) {
    // A few pixels across: a block of the sponsor color is all that reads.
    ctx.fillStyle = car.livery.primary;
    ctx.fillRect(cx - w / 2, rl.Y - w * 0.5, w, w * 0.5);
    return;
  }
  const fc = P3(car.s + tuning.CAR_LENGTH / 2, car.lat, 0);
  const raw = fc ? ((fc.X - cx) / w) * 100 : 0;
  const S = Math.max(-YAW_MAX, Math.min(YAW_MAX, Math.round(raw / YAW_STEP) * YAW_STEP));
  const sp = spriteFor(look, car.livery, car.num, S);
  const u = w / 100;
  ctx.imageSmoothingEnabled = look !== 'pixel';
  ctx.drawImage(
    sp.canvas,
    cx + sp.x0 * u,
    rl.Y - GROUND * u,
    (sp.canvas.width / sp.res) * u,
    (sp.canvas.height / sp.res) * u,
  );
  ctx.imageSmoothingEnabled = true;
  if (car.damage > 0) {
    const sh = SHAPES[look];
    const top = rl.Y - sh.deck * ELEV_H * u;
    scuffs(
      ctx,
      cx - 48 * u,
      top,
      96 * u,
      (sh.deck - sh.sill) * ELEV_H * u,
      car.damage,
      shade(car.livery.primary, 0.4),
    );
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

export function scuffs(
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

export function drawMark(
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
