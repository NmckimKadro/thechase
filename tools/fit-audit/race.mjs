// Fit audit for the race screen: the 3D race in a quick race, a career race and
// Learn to drive, its pause card, results for quick, career and Learn to drive
// races (P1, P40, out), the season-complete screens after the last race, and
// the rotate notice in portrait. Same phones and checks as audit.mjs.
//
//   npx vite --port 5176 --strictPort      # in another terminal
//   FIT_URL=http://localhost:5176/ FIT_SAVES=/tmp/fit-saves node tools/fit-audit/race.mjs [out-dir] [filter]
//
// The race's HUD is drawn on a canvas, so the checks cover its pause card and
// the screens around it; the screenshots show the HUD itself.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { audit, guides } from './checks.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = process.argv[2] ?? '/tmp/fit-race';
const FILTER = process.argv[3] ? new RegExp(process.argv[3]) : null;
const URL = process.env.FIT_URL ?? 'http://localhost:5173/';
const SAVES = process.env.FIT_SAVES ?? '/tmp/fit-saves';
mkdirSync(OUT, { recursive: true });

const PHONES = {
  iphone: { width: 874, height: 402, safe: { l: 62, r: 62, t: 0, b: 21 } },
  android: { width: 844, height: 390, safe: { l: 0, r: 0, t: 0, b: 0 } },
};
const PORTRAIT = { width: 402, height: 874, safe: { l: 0, r: 0, t: 62, b: 34 } };

const save = (name) => (existsSync(`${SAVES}/${name}.json`) ? readFileSync(`${SAVES}/${name}.json`, 'utf8') : null);
const wait = (p, ms) => p.waitForTimeout(ms);

const LONG_NOTES =
  'Ratings: Superspeedways +2, Drafting +1, Restarts −1. +1,234 fans (3 top 10s in a row). New rivals: #12, #48, #9.';

async function quick(p) {
  await p.evaluate(() => chaseDev.quick());
  await p.click('#btn-go');
}
async function career(p) {
  await p.evaluate(() => chaseDev.hub('race'));
  await p.click('#hub .hub-go:not([disabled]), #hub .go:not([disabled])');
  // Big weekends ask a question first (Race day): answer it, then Race.
  await wait(p, 300);
  await answer(p);
}
/** Answers an interview if one is up, and goes on. */
async function answer(p, shot) {
  if (!(await p.isVisible('#interview .iv-answer'))) return;
  if (shot) await shot('interview');
  await p.click('#interview .iv-answer');
  await wait(p, 300);
  await p.click('#interview .hub-go');
  await wait(p, 400);
}
/** Ends the race in a place. */
async function finishAt(p, pos, out = false) {
  await p.evaluate(([pos, out]) => chaseDev.finishNow(pos, out), [pos ?? null, out]);
}
async function notes(p) {
  await p.evaluate((t) => {
    const n = document.querySelector('#results .result-head p:not(.big)');
    if (n) n.textContent = t;
  }, LONG_NOTES);
}

/** Each scenario: settings, a save, and steps that call shot(name). */
const SCENARIOS = [
  {
    name: 'quick',
    settings: { fieldSize: 40, trackId: 'bayshore', difficulty: 'legend' },
    async run(p, shot) {
      await quick(p);
      await wait(p, 1400);
      await shot('race-rolling');
      await wait(p, 7000);
      await shot('race-40');
      await finishAt(p, 1);
      await wait(p, 400);
      await shot('results-quick-p1');
      await finishAt(p, 40, true);
      await wait(p, 400);
      await shot('results-quick-p40-out');
    },
  },
  {
    name: 'paused',
    settings: {},
    save: 'mid',
    async run(p, shot) {
      await career(p);
      await wait(p, 5000);
      await p.keyboard.press('Escape');
      await wait(p, 300);
      await shot('race-paused');
    },
  },
  {
    name: 'veteran',
    settings: {},
    save: 'veteran',
    async run(p, shot) {
      await career(p);
      await wait(p, 8000);
      await shot('race-veteran');
      await finishAt(p, 1);
      await wait(p, 400);
      await shot('results-veteran-p1');
      await notes(p);
      await shot('results-veteran-notes');
    },
  },
  {
    name: 'veteran-p40',
    settings: {},
    save: 'veteran',
    async run(p, shot) {
      await career(p);
      await wait(p, 3000);
      await finishAt(p, 40, true);
      await wait(p, 400);
      await shot('results-veteran-p40-out');
    },
  },
  {
    name: 'large',
    settings: { largeText: true },
    save: 'veteran',
    async run(p, shot) {
      await career(p);
      await wait(p, 4000);
      await p.keyboard.press('Escape');
      await wait(p, 300);
      await shot('race-paused-large');
      await finishAt(p, 3);
      await wait(p, 400);
      await notes(p);
      await shot('results-large');
    },
  },
  {
    name: 'tutorial',
    settings: { tutorialDone: false },
    async run(p, shot) {
      await p.evaluate(() => chaseDev.home());
      await wait(p, 300);
      await p.click('#home .btn.race');
      await wait(p, 1500);
      await shot('race-lessons-rolling');
      await wait(p, 6000);
      await shot('race-lessons-tip');
      await finishAt(p, 1);
      await wait(p, 400);
      await shot('results-tutorial-p1');
    },
  },
  {
    name: 'seasonend',
    settings: {},
    save: 'lastrace',
    async run(p, shot) {
      await career(p);
      await wait(p, 3000);
      await finishAt(p, 1);
      await wait(p, 400);
      await shot('results-seasonend-p1');
      await p.click('#results button.go');
      await wait(p, 500);
      await answer(p, shot);
      await shot('season-home');
      await p.evaluate(() => chaseDev.hub('race'));
      await wait(p, 400);
      await shot('season-complete');
      await p.evaluate(() => chaseDev.home());
      await wait(p, 300);
      await p.click('#home .btn.race');
      await wait(p, 500);
      await shot('season-teams');
    },
  },
];

async function open(browser, phone, saveName, settings) {
  const ctx = await browser.newContext({
    viewport: { width: phone.width, height: phone.height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const careerSave = saveName ? save(saveName) : null;
  await ctx.addInitScript(
    ({ safe, careerSave, settings }) => {
      if (!sessionStorage.getItem('fit-init')) {
        sessionStorage.setItem('fit-init', '1');
        localStorage.clear();
        localStorage.setItem(
          'thechase.settings.v1',
          JSON.stringify({ tutorialDone: true, sound: false, haptics: false, ...settings }),
        );
        if (careerSave) localStorage.setItem('thechase.career.v1', careerSave);
      }
      const set = () => {
        const s = document.documentElement.style;
        s.setProperty('--safe-area-inset-left', `${safe.l}px`);
        s.setProperty('--safe-area-inset-right', `${safe.r}px`);
        s.setProperty('--safe-area-inset-top', `${safe.t}px`);
        s.setProperty('--safe-area-inset-bottom', `${safe.b}px`);
      };
      if (document.documentElement) set();
      else new MutationObserver((_, o) => document.documentElement && (set(), o.disconnect())).observe(document, { childList: true });
      document.addEventListener('DOMContentLoaded', set);
    },
    { safe: phone.safe, careerSave, settings },
  );
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(URL);
  await p.waitForFunction(() => window.chaseDev);
  await p.evaluate(() => document.fonts.ready);
  await wait(p, 300);
  return { ctx, p, errors };
}

const browser = await chromium.launch();
const results = [];
async function shoot(p, phone, file, name) {
  await wait(p, 200);
  const issues = await p.evaluate(audit, phone.safe);
  await p.evaluate(guides, phone.safe);
  await p.screenshot({ path: `${OUT}/${file}.png` });
  await p.evaluate(() => document.querySelector('.fit-guide')?.remove());
  results.push({ screen: name, file: `${file}.png`, issues });
  console.log(file);
}
for (const [phoneName, phone] of Object.entries(PHONES)) {
  for (const sc of SCENARIOS) {
    if (FILTER && !FILTER.test(sc.name)) continue;
    if (sc.save && !save(sc.save)) continue;
    const { ctx, p, errors } = await open(browser, phone, sc.save, sc.settings);
    try {
      await sc.run(p, (n) => shoot(p, phone, `${phoneName}-${n}`, n));
    } catch (e) {
      results.push({ screen: sc.name, file: '', issues: [{ kind: 'error', el: '', detail: String(e).slice(0, 300) }] });
    }
    for (const e of errors) results.push({ screen: sc.name, file: '', issues: [{ kind: 'pageerror', el: '', detail: e.slice(0, 300) }] });
    await ctx.close();
  }
}
if (!FILTER || FILTER.test('rotate')) {
  for (const saveName of [null, 'mid']) {
    const { ctx, p } = await open(browser, PORTRAIT, saveName, {});
    if (saveName) await career(p).catch(() => {});
    else await p.evaluate(() => chaseDev.start());
    await wait(p, 800);
    await shoot(p, PORTRAIT, `portrait-rotate${saveName ? '-race' : ''}`, 'rotate');
    await ctx.close();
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
