/**
 * The steering test page (/steer/): the game's steering race screen on its
 * own, with a menu to pick the track, laps, field and how you drive.
 */
import '@fontsource/jersey-10/latin-400.css';
import './steer-page.css';
import { applyTokens } from '../ui/tokens';
import { TRACKS, trackById } from '../data/tracks';
import { lapTimes, position, type Level, type SteerRace } from './model';
import { createSteerScreen, type SteerRun } from './screen';
import { createAudio } from '../audio/audio';

applyTokens();

interface PageOptions {
  track: string;
  laps: number;
  field: number;
  level: Level;
}
const KEY = 'thechase.steertest.v2';
const DEFAULTS: PageOptions = { track: 'lone-pine', laps: 5, field: 12, level: 'pro' };
function load(): PageOptions {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as PageOptions) };
  } catch {
    return { ...DEFAULTS };
  }
}
let opts = load();

const host = document.getElementById('st-host');
if (!host) throw new Error('#st-host missing');
const audio = createAudio();
window.addEventListener('keydown', () => audio.unlock());
const screen = createSteerScreen(host, { audio });
const BOT = new URLSearchParams(location.search).has('bot');

const config = (): SteerRun => ({
  track: trackById(opts.track),
  seed: Math.floor(Math.random() * 1e9),
  laps: opts.laps,
  field: opts.field,
  playerSlot: Math.floor(opts.field * 0.6),
  level: opts.level,
  cautions: opts.level !== 'rookie',
  bot: BOT,
});

function start() {
  screen.run(config(), { done: showResults, quit: showMenu, restart: config, quitLabel: 'Menu' });
}

const seg = (name: keyof PageOptions, choices: [string | number, string][]) =>
  `<div class="st-seg" data-page="${name}">${choices
    .map(
      ([v, label]) => `<button data-v="${v}" aria-pressed="${opts[name] === v}">${label}</button>`,
    )
    .join('')}</div>`;

function showMenu() {
  const track = trackById(opts.track);
  const el = screen.card(`
    <h2>Steering test</h2>
    <div class="st-opts">
      <div class="st-line">
        <label>Track</label>
        <div class="st-seg">
          <button data-step="-1" aria-label="Previous track">&lsaquo;</button>
          <button disabled>${track.name}</button>
          <button data-step="1" aria-label="Next track">&rsaquo;</button>
        </div>
        <label>Field</label>${seg('level', [
          ['rookie', 'Rookie'],
          ['pro', 'Pro'],
          ['legend', 'Legend'],
        ])}
      </div>
      <div class="st-line">
        <label>Laps</label>${seg('laps', [
          [3, '3'],
          [5, '5'],
          [10, '10'],
        ])}
        <label>Cars</label>${seg('field', [
          [8, '8'],
          [12, '12'],
          [20, '20'],
          [40, '40'],
        ])}
      </div>
    </div>
    ${screen.optionsHtml()}
    <div class="st-row">
      <span class="grow">Car steers Itself: your thumb picks where on the track to drive. Half and Off: your thumb is the steering wheel.</span>
      <button class="st-go" data-act="go">Race</button>
    </div>`);
  screen.wireOptions(el);
  el.querySelectorAll<HTMLElement>('[data-page]').forEach((group) => {
    group.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const name = group.dataset.page as keyof PageOptions;
      const raw = b.dataset.v ?? '';
      opts = { ...opts, [name]: typeof opts[name] === 'number' ? Number(raw) : raw } as PageOptions;
      localStorage.setItem(KEY, JSON.stringify(opts));
      group
        .querySelectorAll('button')
        .forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });
  });
  el.querySelectorAll<HTMLElement>('[data-step]').forEach((b) =>
    b.addEventListener('click', () => {
      const i = TRACKS.findIndex((t) => t.id === opts.track);
      const next = TRACKS[(i + Number(b.dataset.step) + TRACKS.length) % TRACKS.length];
      if (!next) return;
      opts = { ...opts, track: next.id };
      localStorage.setItem(KEY, JSON.stringify(opts));
      showMenu();
    }),
  );
  el.querySelector('[data-act="go"]')?.addEventListener('click', start);
}

function showResults(r: SteerRace) {
  const laps = lapTimes(r, r.player);
  const best = laps.length ? Math.min(...laps).toFixed(2) : '--.--';
  const fieldBest = Math.min(...r.cars.flatMap((c) => lapTimes(r, c)));
  const el = screen.card(`
    <h2>Finished P${position(r, r.player)}</h2>
    <div class="st-results">
      <div>Your best lap<b>${best}</b></div>
      <div>Field's best<b>${Number.isFinite(fieldBest) ? fieldBest.toFixed(2) : '--.--'}</b></div>
      <div>Car<b>${Math.round(100 - r.player.damage)}%</b></div>
    </div>
    <div class="st-row">
      <span class="grow"></span>
      <button class="st-ghost" data-act="menu">Options</button>
      <button class="st-go" data-act="again">Race again</button>
    </div>`);
  el.querySelector('[data-act="again"]')?.addEventListener('click', start);
  el.querySelector('[data-act="menu"]')?.addEventListener('click', showMenu);
}

// A race in the background behind the menu, so the page isn't empty.
start();
showMenu();
