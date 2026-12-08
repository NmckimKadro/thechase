/**
 * Portraits for drivers and crew chiefs: cartoon head and shoulders in the same
 * bold-ink look as the cars (thick outline, flat color). Drawn in a 100 × 100
 * box and scaled to fit. The face is numbers from `faceLook` (identity.ts); the
 * shirt takes the sponsor's or the crew's colors. Drivers wear a fire suit;
 * crew chiefs wear a polo, a radio headset and sometimes a cap, and go gray
 * with age.
 */
import type { FaceLook } from '../career/identity';
import { FACE, SCENE } from './palette';

const INK = SCENE.carInk;
const LINE = 3;

export interface FaceOptions {
  /** A crew chief: polo shirt and radio headset instead of a fire suit. */
  chief?: boolean;
  /** Wears a cap in the shirt's second color (chiefs). */
  cap?: boolean;
  /** Gray hair and smile lines. */
  older?: boolean;
}

type G = CanvasRenderingContext2D;
type Suit = { primary: string; secondary: string };

/** The head: a soft rounded jaw, a little narrower at the chin. */
function head(g: G) {
  g.beginPath();
  g.moveTo(50, 19);
  g.bezierCurveTo(66, 19, 73, 31, 73, 45);
  g.bezierCurveTo(73, 60, 63, 71, 50, 71);
  g.bezierCurveTo(37, 71, 27, 60, 27, 45);
  g.bezierCurveTo(27, 31, 34, 19, 50, 19);
  g.closePath();
}

export function drawFace(
  g: G,
  w: number,
  h: number,
  look: FaceLook,
  suit: Suit,
  opts: FaceOptions = {},
): void {
  const skin = FACE.skin[look.skin] ?? FACE.skin[0];
  const shade = FACE.skinShade[look.skin] ?? FACE.skinShade[0];
  const hair = opts.older ? FACE.gray : (FACE.hair[look.hairColor] ?? FACE.hair[0]);
  // Brows a touch darker than light hair so they read.
  const brow = opts.older || look.hairColor === 3 ? FACE.hair[2] : hair;
  // Spikes don't fit under a headset: chiefs get the crop instead.
  const style = look.hair === 5 && opts.chief ? 0 : look.hair;
  // Zoomed in on the head: the box shows y 10 to 90, the shoulders run off the bottom.
  const u = Math.min(w, h) / 80;
  g.save();
  g.translate((w - 100 * u) / 2, (h - 80 * u) / 2 - 10 * u);
  g.scale(u, u);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = LINE;
  g.strokeStyle = INK;

  const fillStroke = (fill: string) => {
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };

  // Long hair falls behind the head and onto the shoulders.
  if (style === 3 && !opts.cap) {
    g.beginPath();
    g.moveTo(30, 34);
    g.bezierCurveTo(22, 52, 22, 70, 26, 80);
    g.lineTo(74, 80);
    g.bezierCurveTo(78, 70, 78, 52, 70, 34);
    g.closePath();
    fillStroke(hair);
  }

  // Neck with its shadow, then the shirt.
  g.beginPath();
  g.rect(41, 60, 18, 20);
  fillStroke(skin);
  g.fillStyle = shade;
  g.fillRect(42.5, 66, 15, 6);
  body(g, suit, opts.chief === true, fillStroke);

  // Ears.
  for (const x of [27.5, 72.5]) {
    g.beginPath();
    g.ellipse(x, 48, 4.5, 6.5, 0, 0, Math.PI * 2);
    fillStroke(skin);
  }

  // Hair that stands up above the head.
  if (!opts.cap) {
    if (style === 2) {
      g.beginPath();
      for (const [x, y, r] of [
        [31, 33, 8],
        [37, 23, 9],
        [50, 18, 10],
        [63, 23, 9],
        [69, 33, 8],
      ] as const) {
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      }
      fillStroke(hair);
    } else if (style === 5) {
      g.beginPath();
      g.moveTo(28, 36);
      for (const [x, y] of [
        [31, 22],
        [38, 25],
        [43, 14],
        [50, 22],
        [57, 13],
        [62, 23],
        [69, 19],
        [72, 36],
      ] as const)
        g.lineTo(x, y);
      g.closePath();
      fillStroke(hair);
    }
  }

  head(g);
  g.fillStyle = skin;
  g.fill();

  // Inside the head: hair and beard.
  g.save();
  head(g);
  g.clip();
  if (!opts.cap) hairTop(g, style, hair, opts.older === true);
  if (look.beard === 2) {
    g.fillStyle = hair;
    g.beginPath();
    g.moveTo(20, 44);
    g.lineTo(31, 47);
    g.bezierCurveTo(33, 58, 40, 58, 50, 57);
    g.bezierCurveTo(60, 58, 67, 58, 69, 47);
    g.lineTo(80, 44);
    g.lineTo(80, 80);
    g.lineTo(20, 80);
    g.closePath();
    g.fill();
  }
  g.restore();
  head(g);
  g.stroke();

  if (opts.cap) cap(g, suit, fillStroke);

  // Blush.
  g.fillStyle = FACE.blush;
  for (const x of [36, 64]) {
    g.beginPath();
    g.ellipse(x, 55, 5, 3, 0, 0, Math.PI * 2);
    g.fill();
  }

  eyes(g, look);
  brows(g, look.brow, brow);

  // Nose: a small rounded hook.
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(49, 51);
  g.quadraticCurveTo(53.5, 50.5, 53, 54);
  g.quadraticCurveTo(52, 56, 48.5, 55.5);
  g.stroke();

  if (opts.older) {
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(37, 57);
    g.quadraticCurveTo(38, 61, 41, 63);
    g.moveTo(63, 57);
    g.quadraticCurveTo(62, 61, 59, 63);
    g.stroke();
  }

  if (look.beard === 1) {
    g.beginPath();
    g.moveTo(39, 61);
    g.quadraticCurveTo(42, 55, 50, 57);
    g.quadraticCurveTo(58, 55, 61, 61);
    g.quadraticCurveTo(56, 59, 50, 60);
    g.quadraticCurveTo(44, 59, 39, 61);
    g.closePath();
    g.lineWidth = 1.8;
    fillStroke(hair);
  }
  mouth(g, look.mouth, look.beard === 1);

  if (opts.chief) headset(g, fillStroke);
  g.restore();
}

function body(g: G, suit: Suit, chief: boolean, fillStroke: (fill: string) => void) {
  g.lineWidth = LINE;
  g.beginPath();
  g.moveTo(6, 101);
  g.lineTo(11, 86);
  g.quadraticCurveTo(16, 75, 34, 73);
  g.lineTo(66, 73);
  g.quadraticCurveTo(84, 75, 89, 86);
  g.lineTo(94, 101);
  g.closePath();
  fillStroke(suit.primary);
  if (chief) {
    // Polo: two collar flaps and a button placket.
    g.beginPath();
    g.moveTo(37, 72);
    g.lineTo(50, 80);
    g.lineTo(43, 86);
    g.lineTo(34, 76);
    g.closePath();
    g.moveTo(63, 72);
    g.lineTo(50, 80);
    g.lineTo(57, 86);
    g.lineTo(66, 76);
    g.closePath();
    fillStroke(suit.secondary);
    g.beginPath();
    g.moveTo(50, 80);
    g.lineTo(50, 96);
    g.stroke();
    g.fillStyle = INK;
    for (const y of [86, 92]) {
      g.beginPath();
      g.arc(53, y, 1.2, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }
  // Fire suit: a high collar in the second color, a zip and shoulder stripes.
  g.beginPath();
  g.moveTo(37, 73);
  g.lineTo(38, 79);
  g.quadraticCurveTo(50, 83, 62, 79);
  g.lineTo(63, 73);
  g.quadraticCurveTo(50, 76, 37, 73);
  g.closePath();
  fillStroke(suit.secondary);
  g.beginPath();
  g.moveTo(50, 82);
  g.lineTo(50, 101);
  g.stroke();
  g.lineWidth = 4;
  g.strokeStyle = suit.secondary;
  g.beginPath();
  g.moveTo(16, 82);
  g.quadraticCurveTo(24, 77, 33, 77);
  g.moveTo(84, 82);
  g.quadraticCurveTo(76, 77, 67, 77);
  g.stroke();
  g.lineWidth = LINE;
  g.strokeStyle = INK;
}

/** Hair on top of the head, inside its outline. */
function hairTop(g: G, style: number, hair: string, older: boolean) {
  g.fillStyle = hair;
  g.beginPath();
  switch (style) {
    case 0: // crop with a little fringe
      g.moveTo(20, 10);
      g.lineTo(80, 10);
      g.lineTo(80, 34);
      g.lineTo(66, 30);
      g.lineTo(60, 33);
      g.lineTo(52, 29);
      g.lineTo(44, 33);
      g.lineTo(36, 29);
      g.lineTo(20, 35);
      break;
    case 1: // swoop to one side
      g.moveTo(20, 10);
      g.lineTo(80, 10);
      g.lineTo(80, 40);
      g.bezierCurveTo(70, 28, 56, 26, 44, 36);
      g.bezierCurveTo(40, 32, 34, 34, 20, 44);
      break;
    case 2: // curls: the cloud is drawn outside, fill the top here
    case 5: // spikes, the same
      g.moveTo(20, 10);
      g.lineTo(80, 10);
      g.lineTo(80, 34);
      g.quadraticCurveTo(50, 26, 20, 34);
      break;
    case 3: // long, center part
      g.moveTo(20, 10);
      g.lineTo(80, 10);
      g.lineTo(80, 60);
      g.lineTo(69, 60);
      g.bezierCurveTo(68, 40, 60, 30, 50, 29);
      g.bezierCurveTo(40, 30, 32, 40, 31, 60);
      g.lineTo(20, 60);
      break;
    default: // bald on top, a little at the sides
      g.moveTo(20, 36);
      g.lineTo(31, 34);
      g.lineTo(31, 46);
      g.lineTo(20, 48);
      g.closePath();
      g.moveTo(80, 36);
      g.lineTo(69, 34);
      g.lineTo(69, 46);
      g.lineTo(80, 48);
      break;
  }
  g.closePath();
  g.fill();
  if (style !== 4) {
    // A shine across the hair.
    g.strokeStyle = older ? FACE.hair[5] : 'rgba(255, 255, 255, 0.28)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(38, 23);
    g.quadraticCurveTo(44, 20, 50, 21);
    g.stroke();
    g.strokeStyle = INK;
    g.lineWidth = LINE;
  } else {
    // A shine on the bald head.
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    g.beginPath();
    g.ellipse(41, 27, 6, 3, -0.4, 0, Math.PI * 2);
    g.fill();
  }
}

function eyes(g: G, look: FaceLook) {
  // Look a little to one side, so it reads as a person and not a mask.
  const dx = look.skin % 2 === 0 ? 0.8 : -0.8;
  for (const x of [41, 59]) {
    g.beginPath();
    g.ellipse(x, 46, 4, 4.8, 0, 0, Math.PI * 2);
    g.fillStyle = FACE.eye;
    g.fill();
    g.lineWidth = 1.8;
    g.stroke();
    g.fillStyle = INK;
    g.beginPath();
    g.ellipse(x + dx, 46.6, 2.5, 3.1, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = FACE.eye;
    g.beginPath();
    g.arc(x + dx + 0.9, 45.4, 1, 0, Math.PI * 2);
    g.fill();
  }
  g.lineWidth = LINE;
}

function brows(g: G, kind: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = 3.4;
  g.beginPath();
  if (kind === 1) {
    g.moveTo(36, 39);
    g.quadraticCurveTo(41, 35, 46, 38);
    g.moveTo(54, 38);
    g.quadraticCurveTo(59, 35, 64, 39);
  } else if (kind === 2) {
    g.moveTo(36, 37);
    g.lineTo(46, 39.5);
    g.moveTo(54, 39.5);
    g.lineTo(64, 37);
  } else {
    g.moveTo(36, 38.5);
    g.lineTo(46, 38);
    g.moveTo(54, 38);
    g.lineTo(64, 38.5);
  }
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = LINE;
}

function mouth(g: G, kind: number, mustache: boolean) {
  g.lineWidth = 2.2;
  const y = mustache ? 63 : 61;
  if (kind === 1) {
    // Big open grin with teeth.
    g.beginPath();
    g.moveTo(42, y - 1);
    g.quadraticCurveTo(50, y + 1, 58, y - 1);
    g.quadraticCurveTo(57, y + 7, 50, y + 7);
    g.quadraticCurveTo(43, y + 7, 42, y - 1);
    g.closePath();
    g.fillStyle = FACE.mouth;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = FACE.teeth;
    g.fillRect(40, y - 2, 20, 3.4);
    g.restore();
    g.stroke();
  } else if (kind === 2) {
    // Smirk: up on one side.
    g.beginPath();
    g.moveTo(44, y + 1);
    g.quadraticCurveTo(51, y + 3, 57, y - 2);
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(43, y);
    g.quadraticCurveTo(50, y + 5, 57, y);
    g.stroke();
  }
  g.lineWidth = LINE;
}

/** A cap in the shirt's second color: crown, a patch in front, the bill over the brow. */
function cap(g: G, suit: Suit, fillStroke: (f: string) => void) {
  g.beginPath();
  g.moveTo(26.5, 35);
  g.bezierCurveTo(26, 12, 74, 12, 73.5, 35);
  g.quadraticCurveTo(50, 31, 26.5, 35);
  g.closePath();
  fillStroke(suit.secondary);
  g.beginPath();
  g.roundRect(42, 21, 16, 9, 2);
  g.lineWidth = 2;
  fillStroke(suit.primary);
  g.lineWidth = LINE;
  g.beginPath();
  g.moveTo(23, 36);
  g.quadraticCurveTo(50, 29, 77, 36);
  g.quadraticCurveTo(50, 40, 23, 36);
  g.closePath();
  fillStroke(suit.secondary);
}

/** Radio headset: band over the top, cups on both ears, a mic to the mouth. */
function headset(g: G, fillStroke: (f: string) => void) {
  g.lineWidth = 3.4;
  g.strokeStyle = FACE.headset;
  g.beginPath();
  g.moveTo(25, 46);
  g.bezierCurveTo(23, 10, 77, 10, 75, 46);
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = LINE;
  for (const x of [25.5, 74.5]) {
    g.beginPath();
    g.roundRect(x - 5, 40, 10, 15, 4);
    fillStroke(FACE.headset);
  }
  // Mic boom from the left cup toward the mouth.
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(27, 53);
  g.quadraticCurveTo(30, 63, 39, 63);
  g.stroke();
  g.beginPath();
  g.ellipse(40, 63, 2.6, 2.2, 0, 0, Math.PI * 2);
  g.lineWidth = 1.8;
  fillStroke(FACE.headset);
  g.lineWidth = LINE;
}
