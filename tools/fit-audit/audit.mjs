// Fit audit: opens every screen at phone sizes and checks that it fits.
// Phones: the iPhone (874x402, notch margins 62 px each side, 21 px at the
// bottom, set through --safe-area-inset-*) and the 844x390 Android size.
// Checks, per screen: anything that scrolls (only Standings may), content in
// the notch margins or off screen, clipped or ellipsized text, content spilling
// out of its outlined panel, overlapping buttons or text, small touch targets.
//
//   npm run dev                      # in another terminal (port 5173)
//   FIT_SAVES=/tmp/fit-saves npx vitest run tools/fit-audit   # career saves
//   node tools/fit-audit/audit.mjs [out-dir] [filter]
//
// Writes a screenshot per screen and phone, and report.json / report.txt.
import { createRequire } from 'node:module';
// Playwright comes from the machine (it isn't a project dependency).
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = process.argv[2] ?? '/tmp/fit-audit';
const FILTER = process.argv[3] ? new RegExp(process.argv[3]) : null;
const URL = process.env.FIT_URL ?? 'http://localhost:5173/';
const SAVES = process.env.FIT_SAVES ?? '/tmp/fit-saves';
mkdirSync(OUT, { recursive: true });

export const PHONES = {
  iphone: { width: 874, height: 402, safe: { l: 62, r: 62, t: 0, b: 21 } },
  android: { width: 844, height: 390, safe: { l: 0, r: 0, t: 0, b: 0 } },
};

const save = (name) => (existsSync(`${SAVES}/${name}.json`) ? readFileSync(`${SAVES}/${name}.json`, 'utf8') : null);

/** Clicks the visible button whose text matches. */
async function tap(p, sel, text) {
  for (const b of await p.$$(sel)) {
    if (!(await b.isVisible()) || !(await b.isEnabled())) continue;
    const t = ((await b.innerText()) || (await b.getAttribute('aria-label')) || '').trim();
    if (!text || text.test(t)) {
      await b.click();
      await p.waitForTimeout(300);
      return true;
    }
  }
  return false;
}

/** Acts: [name, run] steps run after a screen opens, each followed by a picture. */
const NEW_CAREER_LONG = [
  [
    'form',
    async (p) => {
      await tap(p, '#newcareer button.go', /continue/i);
      const inputs = await p.$$('#newcareer input');
      await inputs[0].fill('Maximilianoxyz');
      await inputs[1].fill('Wolfeschlegelx');
      await tap(p, '#newcareer .nc-teams button', /Cousin/);
      await p.evaluate(() => document.activeElement?.blur());
    },
  ],
  ['news', (p) => tap(p, '#newcareer button.go', /continue/i)],
];
const TOUR = Array.from({ length: 10 }, (_, i) => [
  `tip${i + 1}`,
  async (p) => {
    if (i === 0) {
      await tap(p, '#settings button', /show me/i);
      return;
    }
    if (await tap(p, '.tour-tip button.go', /ok/i)) return;
    // A tap step: tap what the ring marks.
    const r = await p.evaluate(() => {
      const s = document.querySelector('.tour-spot');
      const b = s && !s.hidden ? s.getBoundingClientRect() : null;
      return b && { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    });
    if (r) await p.mouse.click(r.x, r.y);
    await p.waitForTimeout(400);
  },
]);
const TEAM_SIGN = [
  ['p2', (p) => tap(p, '#hub .screen-foot button', /(more|earlier) teams/i)],
  ['wants', (p) => tap(p, '#hub .team-row', /wants you/i)],
];
const SETTINGS_PAGES = [
  ['legend', (p) => tap(p, '#settings .seg button', /legend/i)],
  ['sound', (p) => tap(p, '#settings button', /sound and display/i)],
  ['career', (p) => tap(p, '#settings button', /^career$/i)],
  ['restart', (p) => tap(p, '#settings button', /^restart$/i)],
];

/** Screens: a save to load, and steps run in the page to reach the screen. */
const HUB_TABS = ['race', 'standings', 'schedule', 'garage', 'office', 'staff', 'deals', 'record', 'driver'];
const SCREENS = [
  { name: 'start-fresh', save: null, go: 'chaseDev.start()' },
  { name: 'quick-menu', save: null, go: 'chaseDev.quick()' },
  { name: 'home-fresh', save: null, go: 'chaseDev.home()' },
  { name: 'settings-fresh', save: null, go: 'chaseDev.settings()', pages: true },
  { name: 'newcareer', save: null, go: 'chaseDev.newCareer()', steps: true },
  { name: 'start-career', save: 'mid', go: 'chaseDev.start()' },
  { name: 'start-veteran', save: 'veteran', go: 'chaseDev.start()' },
  { name: 'sponsor-pick', save: 'new-nosponsor', go: "chaseDev.hub('sponsor')", pages: true },
  { name: 'home-new', save: 'new', go: 'chaseDev.home()' },
  { name: 'home-mid', save: 'mid', go: 'chaseDev.home()' },
  { name: 'home-seasonover', save: 'seasonover', go: 'chaseDev.home()' },
  { name: 'home-veteran', save: 'veteran', go: 'chaseDev.home()' },
  { name: 'settings-career', save: 'mid', go: 'chaseDev.settings()', pages: true },
  ...['new', 'mid', 'veteran'].flatMap((s) =>
    HUB_TABS.map((t) => ({ name: `hub-${t}-${s}`, save: s, go: `chaseDev.hub('${t}')`, pages: true })),
  ),
  { name: 'hub-teams-seasonover', save: 'seasonover', go: "chaseDev.hub('teams')", pages: true },
  { name: 'hub-race-seasonover', save: 'seasonover', go: "chaseDev.hub('race')", pages: true },
  // Every step of the start, new career, sponsor, team board and settings screens.
  { name: 'newcareer-long', save: null, go: 'chaseDev.newCareer()', acts: NEW_CAREER_LONG },
  { name: 'tour', save: 'new', go: 'chaseDev.settings()', acts: TOUR },
  { name: 'sponsor-veteran', save: 'veteran', go: "chaseDev.hub('sponsor')" },
  { name: 'teams-sign', save: 'seasonover', go: "chaseDev.hub('teams')", acts: TEAM_SIGN },
  { name: 'settings-pages-fresh', save: null, go: 'chaseDev.settings()', acts: SETTINGS_PAGES },
  { name: 'settings-pages-mid', save: 'mid', go: 'chaseDev.settings()', acts: SETTINGS_PAGES },
  { name: 'settings-pages-veteran', save: 'veteran', go: 'chaseDev.settings()', acts: SETTINGS_PAGES },
  // States a plain open misses: a hired chief (paid, on Staff and the Front office).
  ...['mid', 'veteran'].flatMap((s) => [
    { name: `hub-staff-hired-${s}`, save: s, go: "chaseDev.hub('staff')", act: "document.querySelector('#hub .hire:not([disabled])')?.click()" },
    {
      name: `hub-office-hired-${s}`,
      save: s,
      go: "chaseDev.hub('staff')",
      act: "document.querySelector('#hub .hire:not([disabled])')?.click(); chaseDev.hub('office')",
    },
  ]),
  // Next race's Setup page, More low and More high picked.
  ...['mid', 'veteran'].flatMap((s) =>
    [0, 4].map((i) => ({
      name: `hub-setup-${i}-${s}`,
      save: s,
      go: "chaseDev.hub('race')",
      act: `document.querySelector('#hub .foot-pages button:last-child')?.click(); document.querySelectorAll('#hub .setup-pick .step')[${i}]?.click()`,
    })),
  ),
  // Post-race interviews: each kind's question, then the answer picked.
  ...[
    ['win', '{ position: 1 }', 1],
    ['wrecker', "{ position: 14, newRivals: ['24'] }", 2],
    ['cold', '{ position: 30, out: true, streak: -3 }', 4],
    ['charge', '{ position: 4, start: 31, streak: 2 }', 3],
    ['firstwin', '{ position: 1, start: 22, wins: 1, lapsLed: 3, laps: 40 }', 5],
    ['podium', '{ position: 2, start: 14 }', 6],
    ['led', '{ position: 7, lapsLed: 18, laps: 40 }', 7],
    ['fade', '{ position: 28, start: 2 }', 8],
    ['season', "{ position: 3, points: { phase: 'over', rank: 1, behind: 0, lead: 0, racesLeft: 0, series: 'Premier Series' } }", 9],
    ['bubble', "{ position: 14, start: 14, points: { phase: 'cutoff', rank: 17, behind: 80, lead: 0, racesLeft: 2, cutoff: 16, gap: -12, series: 'Premier Series' } }", 10],
    ['callback', "{ position: 22, start: 8, quote: { text: 'Nobody is going to want to see us next season.', tone: 'bold', kind: 'win', at: 1, track: 'Sunflower Speedway', ago: 1 } }", 11],
  ].flatMap(([kind, over, seed]) =>
    ['mid', 'veteran'].map((s) => ({
      name: `interview-${kind}-${s}`,
      save: s,
      go: `chaseDev.interview(${over}, ${seed})`,
      acts: [['answered', (p) => tap(p, '#interview .iv-answer', /./)]],
    })),
  ),
  // The pre-race question on a big weekend, and the headline on home.
  ...['mid', 'veteran'].flatMap((s) => [
    {
      name: `interview-pre-${s}`,
      save: s,
      go: "chaseDev.preInterview('finale', { phase: 'chase', rank: 2, behind: 12, lead: 0, racesLeft: 1, cutoff: 16, series: 'Premier Series' }, 3)",
    },
    { name: `home-news-${s}`, save: s, go: 'chaseDev.news()' },
    { name: `home-rival-${s}`, save: s, go: "chaseDev.news('x', '24')" },
  ]),
  { name: 'home-hot', save: 'hot', go: 'chaseDev.home()' },
  { name: 'home-cold', save: 'cold', go: 'chaseDev.home()' },
  { name: 'race-hud', save: 'mid', race: true },
  { name: 'race-hud-veteran', save: 'veteran', race: true },
  { name: 'race-paused', save: 'mid', race: true, pause: true },
  { name: 'results-career', save: 'mid', race: true, finish: true },
  { name: 'results-veteran', save: 'veteran', race: true, finish: true },
  { name: 'results-seasonend', save: 'lastrace', race: true, finish: true, pages: true },
  { name: 'race-hud-quick', save: null, quickRace: true },
  { name: 'results-quick', save: null, quickRace: true, finish: true },
];

/** Runs in the page: returns a list of problems on the visible screen. */
function audit(safe) {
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
      el.id !== 'track' &&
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
    // A half star's fill is cut on purpose.
    if (el.classList.contains('part')) continue;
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
function guides(safe) {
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

async function page(browser, phone, saveName) {
  const ctx = await browser.newContext({
    viewport: { width: phone.width, height: phone.height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const career = saveName ? save(saveName) : null;
  await ctx.addInitScript(
    ({ safe, career }) => {
      if (!sessionStorage.getItem('fit-init')) {
        sessionStorage.setItem('fit-init', '1');
        localStorage.clear();
        localStorage.setItem('thechase.settings.v1', JSON.stringify({ tutorialDone: true, sound: false }));
        if (career) localStorage.setItem('thechase.career.v1', career);
      }
      const set = () => {
        if (!document.documentElement) return;
        const s = document.documentElement.style;
        s.setProperty('--safe-area-inset-left', `${safe.l}px`);
        s.setProperty('--safe-area-inset-right', `${safe.r}px`);
        s.setProperty('--safe-area-inset-top', `${safe.t}px`);
        s.setProperty('--safe-area-inset-bottom', `${safe.b}px`);
      };
      set();
      if (!document.documentElement) new MutationObserver((_, o) => document.documentElement && (set(), o.disconnect())).observe(document, { childList: true });
      document.addEventListener('DOMContentLoaded', set);
    },
    { safe: phone.safe, career },
  );
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(URL);
  await p.waitForFunction(() => window.chaseDev);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  return { ctx, p, errors };
}

async function shoot(p, phone, file, results, name) {
  await p.waitForTimeout(250);
  const issues = await p.evaluate(audit, phone.safe);
  await p.evaluate(guides, phone.safe);
  await p.screenshot({ path: `${OUT}/${file}.png` });
  await p.evaluate(() => document.querySelector('.fit-guide')?.remove());
  results.push({ screen: name, file: `${file}.png`, issues });
}

/** The screen's own controls in the bottom row, besides back and Race: their names. */
async function pageButtons(p) {
  return p.evaluate(() => {
    const foot = [...document.querySelectorAll('.screen-foot, .seg')].filter((f) => !f.closest('[hidden]') && f.getBoundingClientRect().height > 0);
    const skip = (b) => b.disabled || b.closest('.foot-week') || ['back-arrow', 'go', 'hub-go', 'step'].some((c) => b.classList.contains(c));
    const names = foot.flatMap((f) => [...f.querySelectorAll('button')]).filter((b) => !skip(b)).map((b) => (b.getAttribute('aria-label') || b.innerText || '').trim().replace(/\s+/g, ' '));
    return [...new Set(names)];
  });
}

/** Clicks the visible bottom-row button with this name (found again after each redraw). */
async function clickNamed(p, name) {
  return p.evaluate((name) => {
    const b = [...document.querySelectorAll('.screen-foot button, .seg button')].find(
      (b) => !b.closest('[hidden]') && b.getBoundingClientRect().height > 0 && (b.getAttribute('aria-label') || b.innerText || '').trim().replace(/\s+/g, ' ') === name,
    );
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }, name);
}

/** Steps a bottom-row pager (Standings' races, Schedule's weeks, Record's pages) one way. */
async function step(p, dir) {
  return p.evaluate((dir) => {
    const w = [...document.querySelectorAll('.foot-week')].find((f) => !f.closest('[hidden]') && f.getBoundingClientRect().height > 0);
    const b = w?.querySelectorAll('button')[dir < 0 ? 0 : 1];
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }, dir);
}

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);

const browser = await chromium.launch();
const results = [];
for (const [phoneName, phone] of Object.entries(PHONES)) {
  for (const sc of SCREENS) {
    const name = `${sc.name}`;
    if (FILTER && !FILTER.test(name)) continue;
    if (sc.save && !save(sc.save)) continue;
    const { ctx, p, errors } = await page(browser, phone, sc.save);
    try {
      const base = `${phoneName}-${name}`;
      if (sc.race || sc.quickRace) {
        if (sc.quickRace) {
          await p.evaluate(() => chaseDev.quick());
          await p.click('#btn-go');
        } else {
          await p.evaluate(() => chaseDev.hub('race'));
          await p.click('#hub .hub-go:not([disabled]), #hub .go:not([disabled])');
        }
        await p.waitForTimeout(6000);
        if (sc.pause) await p.keyboard.press('Escape');
        if (sc.finish) {
          await p.evaluate(() => chaseDev.finishNow());
          await p.waitForTimeout(500);
        }
        await shoot(p, phone, base, results, name);
        if (sc.finish) {
          // Results can lead on to more cards (season complete).
          for (let i = 0; i < 3; i++) {
            const next = await p.$('#results button.go:not([disabled])');
            if (!next || !(await next.isVisible())) break;
            const txt = (await next.innerText()).trim();
            if (/race|menu|home|done/i.test(txt) && i > 0) break;
            await next.click();
            await p.waitForTimeout(400);
            if (!(await p.$('#results:not([hidden])'))) break;
            await shoot(p, phone, `${base}-next${i + 1}`, results, `${name} → ${txt}`);
          }
        }
      } else {
        await p.evaluate(sc.go);
        await p.waitForTimeout(300);
        if (sc.act) {
          await p.evaluate(sc.act);
          await p.waitForTimeout(300);
        }
        await shoot(p, phone, base, results, name);
        if (sc.steps) {
          // New career: welcome → form → news, by the main button.
          // (Random driver fills the form, so Continue works on it.)
          for (let i = 1; i <= 2; i++) {
            if (i === 2) {
              const random = await p.$('#newcareer button:has-text("Random")');
              if (random) await random.click();
            }
            const go = await p.$('#newcareer button.go:not([disabled])');
            if (!go) break;
            await go.click();
            await p.waitForTimeout(400);
            await shoot(p, phone, `${base}-${i}`, results, `${name} step ${i}`);
          }
        }
        for (const [act, run] of sc.acts ?? []) {
          await run(p);
          await shoot(p, phone, `${base}-${act}`, results, `${name} → ${act}`);
        }
        if (sc.pages) {
          // Every page button, then its pager each way to the end (at most 4 steps).
          const walk = async (tag) => {
            for (const dir of [1, -1]) {
              for (let i = 1; i <= 4 && (await step(p, dir)); i++) {
                await shoot(p, phone, `${base}-${tag}${dir > 0 ? 'n' : 'b'}${i}`, results, `${name} ${tag} ${dir > 0 ? '>' : '<'}${i}`);
              }
            }
          };
          await walk('');
          for (const b of await pageButtons(p)) {
            if (!(await clickNamed(p, b))) continue;
            await shoot(p, phone, `${base}-${slug(b)}`, results, `${name} → ${b}`);
            await walk(`${slug(b)}-`);
          }
        }
      }
    } catch (e) {
      results.push({ screen: name, file: '', issues: [{ kind: 'error', el: '', detail: String(e).slice(0, 300) }] });
    }
    for (const e of errors) results.push({ screen: name, file: '', issues: [{ kind: 'pageerror', el: '', detail: e.slice(0, 300) }] });
    await ctx.close().catch(() => {});
    console.log(phoneName, name);
  }
}
await browser.close();
writeFileSync(`${OUT}/report.json`, JSON.stringify(results, null, 1));
const lines = [];
for (const r of results) {
  if (!r.issues.length) continue;
  lines.push(`\n== ${r.file || r.screen} (${r.screen})`);
  for (const i of r.issues) lines.push(`  ${i.kind.padEnd(12)} ${i.el}  ${i.detail}`);
}
writeFileSync(`${OUT}/report.txt`, lines.join('\n'));
const count = {};
for (const r of results) for (const i of r.issues) count[i.kind] = (count[i.kind] ?? 0) + 1;
console.log(`${results.length} shots`, count);
