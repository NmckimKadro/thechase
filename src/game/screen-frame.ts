/**
 * The frame every full-screen menu shares, laid out like Retro Bowl's: the
 * Chase Cash chip always top left, the title in the middle between checkered
 * flags, the year top right, and a bottom row that starts with a square back
 * arrow. The screen's own buttons sit along the bottom after it.
 */

const SVGNS = 'http://www.w3.org/2000/svg';

function el(tag: string, cls: string, ...kids: (Node | string | null)[]): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

/**
 * The top bar. `money` is the balance as text ("40 CC", coins drawn by
 * showCoins); null before a career, when the corners stay empty.
 */
export function screenTop(title: string, money: string | null, year: string | null): HTMLElement {
  return el(
    'header',
    'screen-top',
    money ? el('p', 'chip px', money) : el('span', 'chip-spacer'),
    el('h2', 'home-title px', el('i', 'flag'), el('span', '', title), el('i', 'flag')),
    year ? el('p', 'chip px', year) : el('span', 'chip-spacer'),
  );
}

/** A chunky arrow pointing left, drawn, not typed. */
function arrow(): SVGSVGElement {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVGNS, 'path');
  p.setAttribute('d', 'M2 12 11 3.5V9h11v6H11v5.5z');
  svg.append(p);
  return svg;
}

/** The square back button, bottom left. `where` names it for screen readers. */
export function backButton(where: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', 'ghost back-arrow hub-home') as HTMLButtonElement;
  b.append(arrow());
  b.setAttribute('aria-label', `Back to ${where}`);
  b.title = `Back to ${where}`;
  b.addEventListener('click', onClick);
  return b;
}

/** The bottom row: the back arrow on the left, then links and the screen's own buttons. */
export function screenFoot(
  back: HTMLButtonElement,
  ...actions: (HTMLElement | null)[]
): HTMLElement {
  return el('footer', 'screen-foot', back, ...actions);
}

/** A spanner, for Settings: open jaw top right, handle down to the bottom left. */
export function wrenchIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVGNS, 'path');
  p.setAttribute(
    'd',
    'M15.5 2a6 6 0 0 0-5.6 8.1L2.6 17.4a2 2 0 0 0 0 2.8l1.2 1.2a2 2 0 0 0 2.8 0l7.3-7.3A6 6 0 0 0 22 8.5l-3.6 3.6-3.9-1-1-3.9L17.1 3.6A6 6 0 0 0 15.5 2z',
  );
  svg.append(p);
  return svg;
}
