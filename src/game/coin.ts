/**
 * The Chase Cash coin: a small green coin with CC stamped on it, drawn in SVG
 * wherever money shows. Money is written as text ("40 CC", from `money()`);
 * `showCoins` swaps each "CC" for the coin in a part of the page, now and
 * whenever that part changes, so screens don't each have to draw it.
 */

const SVG = 'http://www.w3.org/2000/svg';

/** One coin, sized to the text around it. */
export function coin(): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'coin';
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', 'Chase Cash');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const rim = document.createElementNS(SVG, 'circle');
  rim.setAttribute('class', 'rim');
  rim.setAttribute('cx', '12');
  rim.setAttribute('cy', '12');
  rim.setAttribute('r', '11');
  const face = document.createElementNS(SVG, 'circle');
  face.setAttribute('class', 'face');
  face.setAttribute('cx', '12');
  face.setAttribute('cy', '12');
  face.setAttribute('r', '8.5');
  const cc = document.createElementNS(SVG, 'text');
  cc.setAttribute('x', '12');
  cc.setAttribute('y', '16.2');
  cc.setAttribute('text-anchor', 'middle');
  cc.textContent = 'CC';
  svg.append(rim, face, cc);
  wrap.append(svg);
  return wrap;
}

/** "CC" as a word of its own, after a number. */
const CC = /\bCC\b/;

function swap(text: Text) {
  const parent = text.parentElement;
  if (!parent || parent.closest('.coin, input, textarea, script, style')) return;
  let node: Text | null = text;
  while (node) {
    const m = CC.exec(node.data);
    if (!m) return;
    // The coin sits right after the number: drop the space before it (CSS adds a hair of room).
    const at = m.index > 0 && node.data[m.index - 1] === ' ' ? m.index - 1 : m.index;
    const after = node.splitText(at);
    const rest = after.splitText(m.index - at + 2);
    after.replaceWith(coin());
    node = rest;
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    swap(root as Text);
    return;
  }
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let n = it.nextNode(); n; n = it.nextNode())
    if (CC.test((n as Text).data)) found.push(n as Text);
  found.forEach(swap);
}

/** Draws the coin for every "CC" under `root`, and keeps doing it as the screens change. */
export function showCoins(root: HTMLElement): void {
  walk(root);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') walk(r.target);
      else r.addedNodes.forEach(walk);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
