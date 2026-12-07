/**
 * A sponsor's logo as an inline SVG: its icon in a badge with the car art's
 * thick ink outline. `round` draws a coin (for the colored band on a sponsor
 * card); `invert` swaps the two colors so the coin stands out on its band.
 */
import { ICONS, logoIcon } from '../data/logos';
import type { Sponsor } from '../data/roster';
import { SCENE } from '../render/palette';

const NS = 'http://www.w3.org/2000/svg';

export function logoBadge(
  sponsor: Sponsor,
  size: number,
  o: { round?: boolean; invert?: boolean } = {},
): SVGSVGElement {
  const fill = o.invert ? sponsor.secondary : sponsor.primary;
  const ink = o.invert ? sponsor.primary : sponsor.secondary;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-6 -6 36 36');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('class', 'logo');
  svg.setAttribute('aria-hidden', 'true');
  const bg = document.createElementNS(NS, o.round ? 'circle' : 'rect');
  if (o.round) {
    bg.setAttribute('cx', '12');
    bg.setAttribute('cy', '12');
    bg.setAttribute('r', '16.5');
  } else {
    bg.setAttribute('x', '-4.5');
    bg.setAttribute('y', '-4.5');
    bg.setAttribute('width', '33');
    bg.setAttribute('height', '33');
    bg.setAttribute('rx', '7');
  }
  bg.setAttribute('fill', fill);
  bg.setAttribute('stroke', SCENE.carInk);
  bg.setAttribute('stroke-width', '2.6');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[logoIcon(sponsor)]);
  p.setAttribute('fill', ink);
  p.setAttribute('fill-rule', 'evenodd');
  p.setAttribute('stroke', SCENE.carInk);
  p.setAttribute('stroke-width', '0.9');
  p.setAttribute('paint-order', 'stroke');
  svg.append(bg, p);
  return svg;
}

/** Relative luminance of a #rrggbb color (WCAG). */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Text color for a sponsor's name on its own body color: the sponsor's second
 * color when it reads (4.5:1), otherwise light or dark ink, whichever reads better.
 */
export function nameInk(sponsor: Sponsor, light: string, dark: string): string {
  if (contrast(sponsor.secondary, sponsor.primary) >= 4.5) return sponsor.secondary;
  return contrast(light, sponsor.primary) >= contrast(dark, sponsor.primary) ? light : dark;
}
