// Fit audit for the race screen: the HUD in many states (countdown, callouts,
// a caution, damage, lapped cars, 40 cars on a 4-lane track, the tutorial tip,
// left-handed and larger text), the pause card, results for quick, career and
// tutorial races (P1, P40, out), the season-complete screens after the last
// race, and the rotate notice in portrait. Same phones and checks as audit.mjs.
//
//   npx vite --port 5176 --strictPort      # in another terminal
//   FIT_URL=http://localhost:5176/ FIT_SAVES=/tmp/fit-saves node tools/fit-audit/race.mjs [out-dir] [filter]
//
// Some states are staged in the page: the race is paused, the pause card
// hidden, and the HUD text set to its longest case (a long callout, the yellow
// flag, lapped gaps), since the sim won't reach them on cue.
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

const LONG_CALLOUT = 'Too hard! That was a dump, not a bump';
const LONG_NOTES =
  'Up half a star: Superspeedways, Drafting, Restarts. Down half a star: Tire saving. +1,234 fans. New rivals: #12, #48, #9.';

async function quick(p) {
  await p.evaluate(() => chaseDev.quick());
  await p.click('#btn-go');
}
async function career(p) {
  await p.evaluate(() => chaseDev.hub('race'));
  await p.click('#hub .hub-go:not([disabled]), #hub .go:not([disabled])');
}
/** Pauses and hides the pause card, so the HUD holds still for staging. */
async function freeze(p) {
  await p.keyboard.press('Escape');
  await wait(p, 200);
  await p.evaluate(() => {
    document.getElementById('overlay').hidden = true;
  });
}
async function callout(p, text = LONG_CALLOUT) {
  await p.evaluate((t) => {
    const s = document.getElementById('say');
    s.textContent = t;
    // As game.ts showCallout does.
    s.classList.toggle('long', t.length > 22);
    s.classList.add('on');
  }, text);
  await wait(p, 300);
}
async function caution(p) {
  await p.evaluate(() => {
    const pill = document.getElementById('draft-pill');
    document.getElementById('draft-word').textContent = 'Caution';
    pill.className = 'pill yellow';
    for (const id of ['spot-low', 'spot-high']) document.getElementById(id).textContent = 'In line';
    const gaps = [...document.querySelectorAll('#board .b-gap')];
    gaps.forEach((g, i) => {
      if (g.textContent) g.textContent = i < 2 ? '−2 laps' : '+1 lap';
    });
  });
}
async function hurt(p) {
  await p.evaluate(() => {
    const r = chaseDev.race();
    r.player.damage = 58;
  });
  await wait(p, 400);
}
/** Ends the race in a place; the staged pause card goes first (a race can't finish paused). */
async function finishAt(p, pos, out = false) {
  await p.evaluate(
    ([pos, out]) => {
      document.getElementById('paused').hidden = true;
      chaseDev.finishNow(pos, out);
    },
    [pos ?? null, out],
  );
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
      await shot('race-countdown');
      await wait(p, 7000);
      await shot('race-hud-40-4lane');
      await hurt(p);
      await freeze(p);
      await callout(p);
      await shot('race-hud-callout-damage');
      await caution(p);
      await shot('race-hud-caution-lapped');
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
      await shot('race-hud-veteran');
      await freeze(p);
      await caution(p);
      await callout(p, 'Caution. #48 is around');
      await shot('race-hud-veteran-caution');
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
    name: 'lefty-large',
    settings: { leftHanded: true, largeText: true },
    save: 'veteran',
    async run(p, shot) {
      await career(p);
      await wait(p, 7000);
      await hurt(p);
      await shot('race-hud-lefty-large');
      await freeze(p);
      await callout(p);
      await caution(p);
      await shot('race-hud-lefty-large-callout');
      await finishAt(p, 3);
      await wait(p, 400);
      await notes(p);
      await shot('results-large');
    },
  },
  {
    name: 'large-paused',
    settings: { largeText: true },
    save: 'mid',
    async run(p, shot) {
      await career(p);
      await wait(p, 4000);
      await p.keyboard.press('Escape');
      await wait(p, 300);
      await shot('race-paused-large');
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
      await shot('race-tutorial-countdown');
      await wait(p, 6000);
      await shot('race-tutorial-tip');
      await finishAt(p, 1);
      await wait(p, 400);
      await shot('results-tutorial-p1');
    },
  },
  {
    name: 'tutorial-large',
    settings: { tutorialDone: false, largeText: true, leftHanded: true },
    async run(p, shot) {
      await p.evaluate(() => chaseDev.home());
      await wait(p, 300);
      await p.click('#home .btn.race');
      await wait(p, 7000);
      await shot('race-tutorial-tip-large');
      await finishAt(p, 6);
      await wait(p, 400);
      await shot('results-tutorial-p6');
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
