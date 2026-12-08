/**
 * A driver portrait on a canvas, for the DOM screens (New career, Garage).
 */
import { faceLook } from '../career/identity';
import { drawFace, type FaceOptions } from '../render/face';

export function faceArt(
  face: number,
  suit: { primary: string; secondary: string },
  size: number,
  cls = 'face-art',
  opts: FaceOptions = {},
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.className = cls;
  c.setAttribute('aria-hidden', 'true');
  paintFace(c, face, suit, size, opts);
  return c;
}

/** Draws (or redraws) a portrait into a canvas at `size` CSS pixels square. */
export function paintFace(
  c: HTMLCanvasElement,
  face: number,
  suit: { primary: string; secondary: string },
  size: number,
  opts: FaceOptions = {},
): void {
  const r = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  c.width = Math.round(size * r);
  c.height = Math.round(size * r);
  c.style.width = `${size}px`;
  c.style.height = `${size}px`;
  const g = c.getContext('2d');
  if (!g) return;
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, size, size);
  drawFace(g, size, size, faceLook(face), suit, opts);
}
