// The in-page checks and guides from audit.mjs, for race.mjs.
/** Runs in the page: returns a list of problems on the visible screen. */
export function audit(safe) {
  const W = innerWidth;
  const H = innerHeight;
  const out = [];
  const seen = new Set();
  const add = (kind, el, detail) => {
    const key = `${kind}|${label(el)}|${detail}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, el: label(el), detail });
  };
  function label(el) {
    if (!el || !el.tagName) return '';
    const cls = [...el.classList].slice(0, 3).join('.');
    const text = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''}${text ? ` "${text}"` : ''}`;
  }
  const shown = (el) => {
    if (el.closest('[hidden]')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const els = [...document.querySelectorAll('body *')].filter(
    (el) => !['SCRIPT', 'STYLE', 'path', 'g', 'rect', 'circle', 'line', 'polygon', 'polyline'].includes(el.tagName) && shown(el),
  );
  const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const content = els.filter(
    (el) =>
      // The race's 3D view and HUD fill the screen: they're drawn, not laid out.
      !(el.tagName === 'CANVAS' && el.getBoundingClientRect().width >= innerWidth - 1) &&
      !el.closest('.fit-guide') &&
      !(el.ownerSVGElement) &&
      (el.tagName === 'BUTTON' || hasText(el) || ['IMG', 'svg', 'CANVAS', 'INPUT', 'SELECT'].includes(el.tagName)),
  );
  // Text rects: the glyphs, not the box.
  const textRect = (el) => {
    if (el.tagName === 'BUTTON' || !hasText(el)) return el.getBoundingClientRect();
    const range = document.createRange();
    let rect = null;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      rect = rect
        ? { left: Math.min(rect.left, r.left), top: Math.min(rect.top, r.top), right: Math.max(rect.right, r.right), bottom: Math.max(rect.bottom, r.bottom) }
        : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
    return rect ?? el.getBoundingClientRect();
  };
  // 1. Scrolling.
  if (document.scrollingElement.scrollHeight > H + 1) add('scroll', document.body, `page ${document.scrollingElement.scrollHeight}px tall`);
  for (const el of els) {
    const cs = getComputedStyle(el);
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) add('scroll', el, `scrolls ${el.scrollHeight - el.clientHeight}px down`);
    if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2) add('scroll', el, `scrolls ${el.scrollWidth - el.clientWidth}px across`);
    // 2. Clipped content (hidden overflow or ellipsis).
    const clipX = /(hidden|clip)/.test(cs.overflowX);
    const clipY = /(hidden|clip)/.test(cs.overflowY);
    if (clipX && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) add('clipped', el, `${el.scrollWidth - el.clientWidth}px cut off across${cs.textOverflow === 'ellipsis' ? ' (ellipsis)' : ''}`);
    if (clipY && el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0 && el !== document.body && el !== document.documentElement) add('clipped', el, `${el.scrollHeight - el.clientHeight}px cut off down`);
  }
  // 3. Safe area and screen edges (content hidden by a clipping parent is skipped:
  // that parent is reported as scrolling or clipped).
  const clippedAway = (el, r) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const b = a.getBoundingClientRect();
      if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1 || r.right <= b.left + 1 || r.left >= b.right - 1) return true;
    }
    return false;
  };
  const seen2 = content.filter((el) => !clippedAway(el, textRect(el)));
  for (const el of seen2) {
    const r = textRect(el);
    if (r.right - r.left < 1) continue;
    const bits = [];
    if (r.left < safe.l - 0.5) bits.push(`left ${Math.round(r.left)} < ${safe.l}`);
    if (r.right > W - safe.r + 0.5) bits.push(`right ${Math.round(r.right)} > ${W - safe.r}`);
    if (r.top < safe.t - 0.5) bits.push(`top ${Math.round(r.top)}`);
    if (r.bottom > H - safe.b + 0.5) bits.push(`bottom ${Math.round(r.bottom)} > ${H - safe.b}`);
    if (bits.length) add(r.right < 0 || r.left > W || r.bottom > H || r.top < 0 ? 'offscreen' : 'notch', el, bits.join(', '));
  }
  // 4. Spilling out of an outlined or filled box.
  const boxy = (el) => {
    const cs = getComputedStyle(el);
    const border = ['Top', 'Right', 'Bottom', 'Left'].some(
      (s) => parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none' && !/rgba\(.*, 0\)|transparent/.test(cs[`border${s}Color`]),
    );
    const bg = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    return border || bg || cs.backgroundImage !== 'none';
  };
  for (const el of seen2) {
    let box = el.parentElement;
    while (box && box !== document.body && !boxy(box)) box = box.parentElement;
    if (!box || box === document.body) continue;
    const b = box.getBoundingClientRect();
    if (b.width >= W - 1 && b.height >= H - 1) continue;
    const r = textRect(el);
    // Titles that sit on the box's top edge on purpose.
    const onEdge = r.top < b.top && r.bottom > b.top && r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom <= b.bottom;
    if (onEdge) continue;
    const d = Math.max(b.left - r.left, r.right - b.right, b.top - r.top, r.bottom - b.bottom);
    if (d > 1.5) add('spill', el, `${Math.round(d)}px outside ${label(box)}`);
  }
  // 5. Overlaps between buttons and text that aren't nested.
  // Invisible hit areas laid over a whole box are fine.
  const hit = (el) => el.tagName === 'BUTTON' && /hit/.test(el.className);
  const rects = seen2.filter((el) => !hit(el) && el.tagName !== 'svg').map((el) => ({ el, r: textRect(el) }));
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const c = rects[j];
      if (a.el.contains(c.el) || c.el.contains(a.el)) continue;
      const ix = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left);
      const iy = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
      if (ix > 2 && iy > 2) {
        // Absolutely placed decorations on purpose (badges) are reported too; judge from the picture.
        add('overlap', a.el, `overlaps ${label(c.el)} by ${Math.round(ix)}x${Math.round(iy)}`);
      }
    }
  }
  // 6. Touch targets.
  for (const el of seen2) {
    if (el.tagName !== 'BUTTON' || el.disabled) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) add('small-target', el, `${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // 7. Tiny text.
  for (const el of seen2) {
    if (!hasText(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11) add('tiny-text', el, `${fs}px`);
  }
  return out;
}

/** Shows the notch, the home bar and the safe edges in the picture. */
export function guides(safe) {
  document.querySelector('.fit-guide')?.remove();
  if (!safe.l && !safe.b) return;
  const g = document.createElement('div');
  g.className = 'fit-guide';
  g.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999';
  g.innerHTML = `
    <div style="position:absolute;left:${safe.l}px;right:${safe.r}px;top:${safe.t}px;bottom:${safe.b}px;outline:1px dashed rgba(255,0,200,.7)"></div>
    <div style="position:absolute;left:10px;top:calc(50% - 63px);width:37px;height:126px;border-radius:19px;background:#000"></div>
    <div style="position:absolute;left:calc(50% - 70px);bottom:8px;width:140px;height:5px;border-radius:3px;background:rgba(255,255,255,.85)"></div>`;
  document.body.appendChild(g);
}

