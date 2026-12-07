/**
 * Driver portraits: head and shoulders in a fire suit, in the same bold-ink
 * look as the cars (thick outline, flat color). Drawn in a 100 × 100 box and
 * scaled to fit. The face is numbers from `faceLook` (identity.ts); the suit
 * takes the sponsor's colors.
 */
import type { FaceLook } from '../career/identity';
import { FACE, SCENE } from './palette';

const INK = SCENE.carInk;
const LINE = 3;

function head(g: CanvasRenderingContext2D) {
  g.beginPath();
  g.ellipse(50, 45, 19, 23, 0, 0, Math.PI * 2);
}

export function drawFace(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  look: FaceLook,
  suit: { primary: string; secondary: string },
): void {
  const skin = FACE.skin[look.skin] ?? FACE.skin[0];
  const hair = FACE.hair[look.hairColor] ?? FACE.hair[0];
  // A little zoomed in: the head and shoulders fill the frame, the suit runs off the sides.
  const u = Math.min(w, h) / 86;
  g.save();
  g.translate((w - 100 * u) / 2, h - 100 * u);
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

  // Long hair falls behind the head and neck.
  if (look.hair === 3) {
    g.beginPath();
    g.roundRect(28, 26, 44, 44, 14);
    fillStroke(hair);
  }

  // Neck, then the suit over its base.
  g.beginPath();
  g.rect(42, 60, 16, 20);
  fillStroke(skin);
  g.beginPath();
  g.moveTo(8, 101);
  g.lineTo(13, 86);
  g.quadraticCurveTo(17, 76, 34, 74);
  g.lineTo(66, 74);
  g.quadraticCurveTo(83, 76, 87, 86);
  g.lineTo(92, 101);
  g.closePath();
  fillStroke(suit.primary);
  // Collar and a stripe down the front.
  g.beginPath();
  g.moveTo(36, 74);
  g.lineTo(50, 86);
  g.lineTo(64, 74);
  g.lineTo(58, 72);
  g.lineTo(50, 79);
  g.lineTo(42, 72);
  g.closePath();
  fillStroke(suit.secondary);
  g.beginPath();
  g.moveTo(50, 86);
  g.lineTo(50, 101);
  g.stroke();

  // Ears, then the head.
  for (const x of [31, 69]) {
    g.beginPath();
    g.ellipse(x, 47, 4, 6, 0, 0, Math.PI * 2);
    fillStroke(skin);
  }
  // Curls and the flat top stand up above the head.
  if (look.hair === 2) {
    g.beginPath();
    for (const [x, y, r] of [
      [36, 28, 8],
      [46, 23, 9],
      [57, 23, 9],
      [65, 29, 8],
    ] as const) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    }
    fillStroke(hair);
  } else if (look.hair === 5) {
    g.beginPath();
    g.roundRect(32, 14, 36, 18, 4);
    fillStroke(hair);
  }
  head(g);
  g.fillStyle = skin;
  g.fill();

  // Hair and beard inside the head's outline.
  g.save();
  head(g);
  g.clip();
  g.fillStyle = hair;
  g.beginPath();
  switch (look.hair) {
    case 0: // buzz
      g.rect(20, 10, 60, 19);
      break;
    case 1: // side part
      g.moveTo(20, 10);
      g.lineTo(80, 10);
      g.lineTo(80, 36);
      g.quadraticCurveTo(62, 26, 44, 33);
      g.lineTo(20, 42);
      break;
    case 2: // curls
    case 5: // flat top
      g.rect(20, 10, 60, 23);
      break;
    case 3: // long
      g.moveTo(20, 10);
      g.lineTo(80, 10);
      g.lineTo(80, 50);
      g.lineTo(67, 50);
      g.quadraticCurveTo(64, 30, 50, 30);
      g.quadraticCurveTo(36, 30, 33, 50);
      g.lineTo(20, 50);
      break;
    default: // bald
      break;
  }
  g.fill();
  if (look.beard === 2) {
    g.beginPath();
    g.moveTo(20, 46);
    g.lineTo(33, 50);
    g.quadraticCurveTo(50, 56, 67, 50);
    g.lineTo(80, 46);
    g.lineTo(80, 80);
    g.lineTo(20, 80);
    g.closePath();
    g.fill();
  }
  g.restore();
  head(g);
  g.stroke();

  // Brows, eyes, nose, mustache and mouth.
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(38, 39);
  g.lineTo(46, 38);
  g.moveTo(54, 38);
  g.lineTo(62, 39);
  g.stroke();
  g.fillStyle = INK;
  for (const x of [42, 58]) {
    g.beginPath();
    g.arc(x, 45, 2.4, 0, Math.PI * 2);
    g.fill();
  }
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(50, 47);
  g.lineTo(48.5, 53);
  g.lineTo(51.5, 53);
  g.stroke();
  if (look.beard === 1) {
    g.beginPath();
    g.roundRect(42, 54.5, 16, 4.5, 2);
    g.fillStyle = hair;
    g.fill();
    g.lineWidth = 1.6;
    g.stroke();
  }
  g.lineWidth = 2.2;
  g.strokeStyle = look.beard === 2 ? INK : FACE.mouth;
  g.beginPath();
  g.moveTo(45, 60);
  g.quadraticCurveTo(50, 63, 55, 60);
  g.stroke();
  g.restore();
}
