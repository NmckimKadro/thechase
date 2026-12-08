/**
 * A car make's pixel badge as an inline SVG, for the DOM screens and the race
 * board. One rect per pixel, crisp edges, sized by height.
 */
import { MAKES, MAKE_SIZE, type MakeId } from '../data/makes';
import { MAKE_INK } from '../render/palette';

const NS = 'http://www.w3.org/2000/svg';

const cache = new Map<MakeId, string>();

function rects(id: MakeId): string {
  let out = cache.get(id);
  if (out !== undefined) return out;
  out = '';
  MAKES[id].pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = MAKE_INK[row[x] ?? '.'];
      if (fill) out += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${fill}"/>`;
    }
  });
  cache.set(id, out);
  return out;
}

/** The badge, `height` CSS pixels tall. Labelled with the make's name. */
export function makeBadge(id: MakeId, height = 14): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${MAKE_SIZE.w} ${MAKE_SIZE.h}`);
  svg.setAttribute('width', String(Math.round((height * MAKE_SIZE.w) / MAKE_SIZE.h)));
  svg.setAttribute('height', String(height));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', MAKES[id].name);
  svg.classList.add('make-badge');
  svg.innerHTML = rects(id);
  return svg;
}
