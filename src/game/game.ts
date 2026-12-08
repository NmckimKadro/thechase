/**
 * The race screen: menu → countdown → race → results. Owns the fixed-timestep
 * loop, feeds player input to the sim, and hands sim state to the renderer.
 */
import { CAMERAS, createRenderer, DEFAULT_CAMERA, type CameraName } from '../render/renderer';
import {
  createRace,
  currentLap,
  drainEvents,
  playerCar,
  position,
  setBrake,
  setPush,
  shiftLane,
  spotter,
  toMph,
  step,
  tuning,
  type Difficulty,
  type RaceState,
  startingGrid,
  type GridEntry,
  type Track,
  type TrackKind,
} from '../sim';
import {
  DRIVERS,
  fieldFor,
  PLAYER,
  setActiveRoster,
  setPlayerCar,
  STAR_PACE,
  STAR_PAR,
  HOUSE_SPONSOR,
  NO_SPONSOR,
} from '../data/roster';
import { trackById, TRACKS } from '../data/tracks';
import { lapsFor, type RaceLength } from '../data/race-length';
import { earningsFor, money } from '../data/purse';
import { createBoard } from '../ui/board';
import { calloutFor, finishLine } from '../ui/callouts';
import { speedoReading } from '../ui/speedo';
import {
  createTutorial,
  currentStep,
  QUIET_DURING_LESSONS,
  TUTORIAL_RACE,
  tutorialProgress,
  tutorialTip,
  updateTutorial,
  type Tutorial,
} from '../ui/tutorial';
import { color } from '../ui/tokens';
import { createAudio } from '../audio/audio';
import { packLevel, spotterCall, type SpotState } from '../audio/cues';
import { advance, createFixedStep } from './loop';
import { clearSavedRace, loadSavedRace, saveLastRace, saveRace } from './saved-race';
import {
  closeSeason,
  hireChief,
  refreshHires,
  finishRace,
  newCareer,
  raceSetup,
  setRaceOptions,
  signSponsor,
  carTeam,
  pickGoal,
  seriesOf,
  type Career,
  type RaceReport,
} from '../career/career';
import { upgradeShop } from '../career/facilities';
import { sponsorLook, type SponsorGoal } from '../career/sponsor';
import { costsLine, RATING_LABELS } from '../ui/hub';
import { clearCareer, loadCareer, saveCareer } from './career-save';
import { createSettingsView, type SettingsState } from './settings-view';
import { createHubView } from './hub-view';
import type { HubTab } from '../ui/hub';
import { createHomeView } from './home-view';
import { createStartView } from './start-view';
import { createNewCareerView } from './new-career-view';
import { createTourView } from './tour-view';
import { showCoins } from './coin';
import type { Identity } from '../career/identity';
import { teamSeat } from '../career/contracts';
import { addFrame, budgetScale, createBudget } from './frame-budget';
import { keepAwake, onBackground } from '../platform/device';
import {
  deviceStore,
  FIELD_SIZES,
  loadSettings,
  saveSettings,
  type FieldSize,
  type Settings,
} from './settings';

const FIELD_WORDS: Record<FieldSize, string> = { 10: 'Ten', 20: 'Twenty', 40: 'Forty' };
/** Your team rating (1-10) until the career has teams: mid-pack. */
const PLAYER_TEAM = 6;

/** Camera from ?cam=close|mid|far, for comparing distances on a phone. */
function cameraFromUrl(): CameraName {
  const name = new URLSearchParams(window.location.search).get('cam');
  return name && name in CAMERAS ? (name as CameraName) : DEFAULT_CAMERA;
}

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e as T;
}

export function startGame(): void {
  const canvas = el<HTMLCanvasElement>('track');
  let camera = cameraFromUrl();
  const renderer = createRenderer(canvas, camera);
  const overlay = el('overlay');
  showCoins(overlay);
  const menu = el('menu');
  const results = el('results');
  const pausedCard = el('paused');
  const hubCard = el('hub');
  const homeCard = el('home');
  const startCard = el('start');
  const newCareerCard = el('newcareer');
  const settingsCard = el('settings');
  const pauseBtn = el<HTMLButtonElement>('btn-pause');
  const say = el('say');
  const low = el<HTMLButtonElement>('btn-low');
  const high = el<HTMLButtonElement>('btn-high');
  const push = el<HTMLButtonElement>('btn-push');
  const brake = el<HTMLButtonElement>('btn-brake');
  const hud = {
    pos: el('hud-pos'),
    of: el('hud-of'),
    lap: el('hud-lap'),
    mph: el('hud-mph'),
    speedo: el('speedo'),
    speedoFill: el('speedo-fill'),
    speedoMark: el('speedo-mark'),
    speedoLabel: el('speedo-label'),
    carMeter: el('car-meter'),
    carLabel: el('car-label'),
    carFill: el('car-fill'),
    tireMeter: el('tire-meter'),
    tireLabel: el('tire-label'),
    tireFill: el('tire-fill'),
    draftPill: el('draft-pill'),
    spotLow: el('spot-low'),
    spotHigh: el('spot-high'),
  };

  // Career races show each car's make on the board; quick races don't.
  const board = createBoard(el('board'), (num) =>
    career && careerGoal ? (carTeam(career, num)?.make ?? null) : null,
  );
  const store = deviceStore();
  const settings: Settings = loadSettings(
    store,
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const audio = createAudio();
  let spotWas: [SpotState, SpotState] = ['clear', 'clear'];
  let difficulty: Difficulty = settings.difficulty;
  let fieldSize: FieldSize = settings.fieldSize;
  let track: Track = trackById(settings.trackId);
  let raceLength: RaceLength = settings.raceLength;
  /** True while `race` is the one the menu shows (its grid hasn't been raced yet). */
  let fresh = false;
  let race: RaceState = newRace();
  let running = false;
  /** Paused mid-race: the sim stops stepping and input is ignored. */
  let paused = false;
  const loop = createFixedStep();
  let prevS = new Float64Array(race.cars.length);
  let prevLane = new Float64Array(race.cars.length);
  let sayTimer = 0;
  let hudKey = '';
  /** The tutorial in progress, or null for a normal race. */
  let tutorial: Tutorial | null = null;
  const tip = el('tip');
  const tipTitle = el('tip-title');
  const tipBody = el('tip-body');
  const tipNote = el('tip-note');
  const tipStep = el('tip-step');
  let tipShown = '';
  /** The career on this device, if one has started. */
  let career: Career | null = loadCareer(store);
  /** Set while the race on track is the career's next race: its sponsor goal. */
  let careerGoal: SponsorGoal | null = null;

  /** The tutorial race: Rookie at Sunflower Speedway, a small field, you start at the back. */
  function tutorialRace(): RaceState {
    const ai = fieldFor(TUTORIAL_RACE.fieldSize);
    setActiveRoster(DRIVERS);
    return createRace({
      seed: 2026,
      difficulty: TUTORIAL_RACE.difficulty,
      fieldSize: TUTORIAL_RACE.fieldSize,
      laps: TUTORIAL_RACE.laps,
      track: trackById(TUTORIAL_RACE.trackId),
      playerSlot: TUTORIAL_RACE.playerSlot,
      aiNumbers: ai.map((d) => d.number),
      aiTraits: ai.map((d) => ({ rating: d.rating, style: d.style })),
      starPar: STAR_PAR,
      starPace: STAR_PACE,
      playerNumber: PLAYER.number,
    });
  }

  function goLabel() {
    el('btn-go').textContent = settings.tutorialDone ? 'Roll to green' : 'Learn to drive';
    menuText();
  }

  function endTutorial() {
    tutorial = null;
    settings.tutorialDone = true;
    saveSettings(store, settings);
    goLabel();
  }

  function finishTutorial(pos: number) {
    endTutorial();
    setPushHeld(false);
    setBrakeHeld(false);
    running = false;
    pauseBtn.hidden = true;
    results.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'result-head';
    const big = document.createElement('p');
    big.className = 'big px';
    big.textContent = `P${pos}`;
    const words = document.createElement('div');
    const h = document.createElement('h2');
    h.className = 'px';
    h.textContent = pos === 1 ? 'You won your first race.' : 'Tutorial done.';
    const p = document.createElement('p');
    p.textContent =
      'You know the controls. Start your career, or try a quick race from the main menu.';
    words.append(h, p);
    head.append(big, words);
    const row = document.createElement('div');
    row.className = 'row';
    const menuBtn = document.createElement('button');
    menuBtn.className = 'go px';
    menuBtn.textContent = 'Continue';
    menuBtn.onclick = () => {
      quit();
      showHome();
    };
    const again = document.createElement('button');
    again.className = 'ghost px';
    again.textContent = 'Tutorial again';
    again.onclick = () => {
      tutorial = createTutorial();
      start();
    };
    row.append(menuBtn, again);
    results.append(head, row);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    menuBtn.focus({ preventScroll: true });
  }

  /** Show the tutorial's current tip (only when it changes). */
  function updateTip() {
    if (!tutorial || !running) return;
    updateTutorial(tutorial, race);
    const t = tutorialTip(tutorial);
    const key = `${t.title}|${tutorial.note}`;
    if (key === tipShown) return;
    tipShown = key;
    const progress = tutorialProgress(tutorial);
    tipStep.textContent = progress ? `Lesson ${progress.step} of ${progress.of}` : 'Lessons done';
    tipTitle.textContent = t.title;
    tipBody.textContent = t.body;
    tipNote.textContent = tutorial.note;
    tipNote.hidden = !tutorial.note;
  }

  function newRace(): RaceState {
    // The seed comes from the clock here, outside the sim; the race itself is deterministic.
    const seed = (Date.now() ^ (performance.now() * 1000)) >>> 0;
    // The grid comes from ratings, not qualifying. Until the career has teams,
    // a driver's team rating follows their stars, and yours is mid-pack.
    const ai = fieldFor(fieldSize);
    const entries: GridEntry[] = [
      { team: PLAYER_TEAM, stars: PLAYER.rating },
      ...ai.map((d) => ({ team: 1 + (d.rating - 0.5) * 2, stars: d.rating })),
    ];
    const order = startingGrid(entries, seed);
    const aiInOrder = order.filter((i) => i > 0).map((i) => ai[i - 1] ?? PLAYER);
    fresh = true;
    setActiveRoster(DRIVERS);
    return createRace({
      seed,
      difficulty,
      fieldSize,
      laps: lapsFor(track, raceLength),
      track,
      playerSlot: order.indexOf(0),
      aiNumbers: aiInOrder.map((d) => d.number),
      aiTraits: aiInOrder.map((d) => ({ rating: d.rating, style: d.style })),
      starPar: STAR_PAR,
      starPace: STAR_PACE,
      playerNumber: PLAYER.number,
    });
  }

  function snapshot() {
    if (prevS.length !== race.cars.length) {
      prevS = new Float64Array(race.cars.length);
      prevLane = new Float64Array(race.cars.length);
    }
    for (const c of race.cars) {
      prevS[c.id] = c.s;
      prevLane[c.id] = c.lane;
    }
  }

  function start() {
    audio.unlock();
    spotWas = ['clear', 'clear'];
    enterFullscreen();
    // Race the grid the menu showed; "Race again" gets a new one.
    if (!fresh) race = tutorial ? tutorialRace() : (careerRace() ?? newRace());
    fresh = false;
    tipShown = '';
    tip.hidden = !tutorial;
    snapshot();
    loop.carry = 0;
    running = true;
    paused = false;
    pauseBtn.hidden = false;
    hudKey = '';
    overlay.hidden = true;
    pausedCard.hidden = true;
    homeCard.hidden = true;
    newCareerCard.hidden = true;
    setPushHeld(false);
    setBrakeHeld(false);
  }

  /**
   * In a phone browser tab, go full screen and hold landscape when a race starts
   * (Android allows both; iPhone Safari ignores them, and the installed app is
   * already full screen). Only on touch screens, so desktop play isn't disturbed.
   */
  function enterFullscreen() {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const standalone = window.matchMedia(
      '(display-mode: fullscreen), (display-mode: standalone)',
    ).matches;
    if (!touch || standalone || document.fullscreenElement) return;
    const root = document.documentElement;
    if (!root.requestFullscreen) return;
    root
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        return orientation.lock?.('landscape');
      })
      .catch(() => {
        // Not allowed here; the game still plays in the tab.
      });
  }

  function showCallout(text: string, seconds: number) {
    say.textContent = text;
    say.classList.add('on');
    sayTimer = seconds;
  }

  function nudge(b: HTMLElement) {
    b.classList.remove('nope');
    void b.offsetWidth;
    b.classList.add('nope');
  }

  function handleEvents() {
    for (const e of drainEvents(race)) {
      if (e.type === 'blocked') nudge(e.dir < 0 ? low : high);
      if (e.type === 'finished') finish(e.position, e.out);
      // Saved every lap, and on pause, in case the app is closed.
      if (e.type === 'lap' && !tutorial) saveRace(store, race);
      audio.event(e);
      // During the lessons, the tip has the floor: chatter waits.
      const lesson = tutorial && currentStep(tutorial) !== 'go';
      if (lesson && QUIET_DURING_LESSONS.includes(e.type)) continue;
      const c = calloutFor(e, race);
      if (c) showCallout(c.text, c.seconds);
    }
  }

  function finish(pos: number, out: boolean) {
    clearSavedRace(store);
    tip.hidden = true;
    if (tutorial) {
      finishTutorial(pos);
      return;
    }
    // Kept for bug reports: the seed, the field and every input replay the race.
    saveLastRace(store, race, pos);
    if (career && careerGoal) {
      const done = finishRace(career, race, careerGoal);
      career = done.career;
      careerGoal = null;
      saveCareer(store, career);
      careerResults(pos, out, done.report);
      return;
    }
    setPushHeld(false);
    setBrakeHeld(false);
    running = false;
    pauseBtn.hidden = true;
    const startPos = race.config.playerSlot + 1;
    const moved =
      pos < startPos
        ? `Gained ${startPos - pos} ${startPos - pos === 1 ? 'spot' : 'spots'}`
        : pos > startPos
          ? `Lost ${pos - startPos} ${pos - startPos === 1 ? 'spot' : 'spots'}`
          : 'Held position';
    const extra =
      race.config.difficulty !== 'rookie'
        ? ` Contact ${race.stats.contacts}, damage ${Math.round(race.player.damage)}%, tires left ${Math.round(race.player.tire)}%.`
        : '';
    const st = race.stats;
    const pay = earningsFor(pos, race.cars.length, st.lapsLed);
    const best = st.bestLap > 0 ? st.bestLap : 0;
    // The game's laps are shorter than the real thing, so show the average speed.
    const bestMph = best > 0 ? toMph(race.track.length / best, race.track) : 0;
    const tiles: [string, string, string][] = [
      [
        'Laps led',
        String(st.lapsLed),
        st.lapsLed > 0 ? `of ${race.config.laps}` : 'Lead one next time',
      ],
      [
        'Passes',
        String(st.passes),
        st.cautions > 0
          ? `${st.cautions} ${st.cautions === 1 ? 'caution' : 'cautions'}`
          : 'No cautions',
      ],
      [
        'Best lap',
        best > 0 ? `${best.toFixed(2)}s` : 'None',
        best > 0 ? `${Math.round(bestMph)} mph` : '',
      ],
      [
        'Earnings',
        money(pay.total),
        pay.lapsLed > 0 ? `${money(pay.lapsLed)} for laps led` : 'Prize money',
      ],
    ];
    // Offer the next step up, or a step down from Legend.
    const other: Difficulty =
      difficulty === 'rookie' ? 'pro' : difficulty === 'pro' ? 'legend' : 'pro';
    results.innerHTML = '';
    const big = document.createElement('p');
    big.className = 'big px';
    big.textContent = `P${pos}`;
    const h = document.createElement('h2');
    h.className = 'px';
    h.textContent = out ? 'Too much damage. Your race is over.' : finishLine(pos);
    const p = document.createElement('p');
    p.textContent = `${moved} from P${startPos}.${extra}`;
    const row = document.createElement('div');
    row.className = 'row';
    const again = document.createElement('button');
    again.className = 'go px';
    again.textContent = 'Race again';
    again.onclick = start;
    const swap = document.createElement('button');
    swap.className = 'ghost px';
    swap.textContent = `Try ${other[0]?.toUpperCase()}${other.slice(1)}`;
    swap.onclick = () => {
      setDifficulty(other);
      start();
    };
    const homeBtn = document.createElement('button');
    homeBtn.className = 'ghost px';
    homeBtn.textContent = 'Menu';
    homeBtn.onclick = quit;
    row.className = 'row go-three';
    row.append(again, swap, homeBtn);
    const stats = document.createElement('dl');
    stats.className = 'stats';
    for (const [label, value, note] of tiles) {
      const tile = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.className = 'px';
      dd.textContent = value;
      const small = document.createElement('small');
      small.textContent = note;
      tile.append(dt, dd, small);
      stats.append(tile);
    }
    const head = document.createElement('div');
    head.className = 'result-head';
    const words = document.createElement('div');
    words.append(h, p);
    head.append(big, words);
    results.append(head, stats, row);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    again.focus({ preventScroll: true });
  }

  /** Meter color for "fine": green, or blue with the color-blind setting. */
  function good() {
    return settings.colorBlind ? color.draft : color.clear;
  }

  function updateHud() {
    const P = playerCar(race);
    const lap = currentLap(race);
    const pos = position(race, P);
    const live = race.phase === 'race';
    const ls = live && !race.caution ? spotter(race, -1) : 'clear';
    const hs = live && !race.caution ? spotter(race, 1) : 'clear';
    // The spotter calls a car alongside, and "Clear" once it's gone.
    const callLow = spotterCall(-1, spotWas[0], ls);
    const callHigh = spotterCall(1, spotWas[1], hs);
    spotWas = [ls, hs];
    const call = callLow && callLow !== 'Clear' ? callLow : (callHigh ?? callLow);
    if (call && live) audio.say(call);
    const tire = race.player.tire;
    const drafting = P.drafting && live;
    const sp = speedoReading(race);
    const key = [
      pos,
      lap,
      Math.round(P.v * 4),
      sp.state,
      sp.markMph,
      Math.round(tire),
      Math.round(race.player.damage),
      drafting,
      ls,
      hs,
      difficulty,
      race.phase,
      P.lane,
      P.laneTarget,
      race.caution ? 'yellow' : 'green',
    ].join('|');
    if (key === hudKey) return;
    hudKey = key;
    hud.pos.textContent = `P${pos}`;
    hud.of.textContent = `/${race.cars.length}`;
    hud.lap.textContent = `${lap}/${race.config.laps}`;
    hud.mph.textContent = `${sp.mph}`;
    hud.speedoFill.style.width = `${sp.fill * 100}%`;
    hud.speedoMark.hidden = sp.mark === null;
    if (sp.mark !== null) hud.speedoMark.style.left = `${sp.mark * 100}%`;
    hud.speedo.dataset.state = sp.state;
    hud.speedoLabel.textContent = sp.label;
    // Rookie damage is cosmetic and there's no tire wear, so there's nothing to watch.
    const health = 100 - race.player.damage;
    hud.carMeter.hidden = race.config.difficulty === 'rookie';
    hud.carLabel.textContent = `Car ${Math.round(health)}%`;
    hud.carFill.style.width = `${health}%`;
    hud.carFill.style.backgroundColor =
      health > 70 ? good() : health > 35 ? color.caution : color.danger;
    hud.tireMeter.hidden = race.config.difficulty === 'rookie';
    hud.tireLabel.textContent = `Tires ${Math.round(tire)}%`;
    hud.tireFill.style.width = `${tire}%`;
    hud.tireFill.style.backgroundColor =
      tire > 55 ? good() : tire > 25 ? color.caution : color.danger;
    // Under yellow the pill carries the flag instead of the draft.
    const yellow = race.caution;
    hud.draftPill.classList.toggle('on', drafting && !yellow);
    hud.draftPill.classList.toggle('yellow', !!yellow);
    hud.draftPill.textContent = yellow ? 'Caution' : drafting ? 'In the draft' : 'Draft';
    for (const [b, s, st, word] of [
      [low, hud.spotLow, ls, 'low'],
      [high, hud.spotHigh, hs, 'high'],
    ] as const) {
      b.classList.toggle('car', st === 'car');
      b.classList.toggle('wall', st === 'wall');
      // Lined up for the start or a restart, the lanes are set until green.
      s.textContent =
        !live || race.caution
          ? 'In line'
          : st === 'car'
            ? `Car ${word}`
            : st === 'wall'
              ? word === 'low'
                ? 'Apron'
                : 'Wall'
              : 'Clear';
    }
  }

  // Pause: from the button, Escape or P, or when the phone sends the game to
  // the background. The race only moves again when the player taps Resume.
  function pause() {
    if (!running || paused) return;
    setPushHeld(false);
    setBrakeHeld(false);
    paused = true;
    if (!tutorial) saveRace(store, race);
    const lap = Math.min(currentLap(race), race.config.laps);
    el('paused-sub').textContent =
      race.phase === 'countdown'
        ? 'Lined up and waiting for green.'
        : `Lap ${lap} of ${race.config.laps}, running P${position(race, playerCar(race))}.`;
    menu.hidden = true;
    homeCard.hidden = true;
    results.hidden = true;
    el('btn-quit').textContent = careerGoal
      ? 'Back to career'
      : tutorial
        ? 'Quit to home'
        : 'Quit to menu';
    pausedCard.hidden = false;
    overlay.hidden = false;
    el('btn-resume').focus({ preventScroll: true });
  }
  function resume() {
    if (!paused) return;
    paused = false;
    loop.carry = 0;
    pausedCard.hidden = true;
    overlay.hidden = true;
  }
  function quit() {
    clearSavedRace(store);
    const wasTutorial = tutorial !== null;
    if (tutorial) endTutorial();
    tip.hidden = true;
    paused = false;
    running = false;
    pauseBtn.hidden = true;
    pausedCard.hidden = true;
    results.hidden = true;
    if (careerGoal) {
      // Back to the hub; the race waits, same grid, until it's run.
      careerGoal = null;
      race = newRace();
      snapshot();
      hudKey = '';
      openHub();
      return;
    }
    race = newRace();
    snapshot();
    menuText();
    hudKey = '';
    // The tutorial is the career's first step; a quick race goes back to the start.
    if (wasTutorial) showHome();
    else showStart();
  }

  /**
   * A race saved when the app was closed: put it back, paused, so the player
   * picks Resume (or Restart, or Quit).
   */
  function resumeSaved() {
    // A career race keeps its series' version of the track (draft, tire wear).
    const next = career ? raceSetup(career) : null;
    const saved = loadSavedRace(store, (id) =>
      next && next.track.id === id ? next.track : TRACKS.find((t) => t.id === id),
    );
    if (!saved) return;
    if (career && next && next.config.seed === saved.config.seed) {
      careerGoal = next.goal;
      setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
      race = saved;
      fresh = false;
      snapshot();
      running = true;
      paused = false;
      pauseBtn.hidden = false;
      menu.hidden = true;
      hudKey = '';
      pause();
      el('paused-sub').textContent =
        `Picking up where you left off. ${el('paused-sub').textContent}`;
      return;
    }
    // Not the career's race after all: back to the plain track.
    if (next && saved.track === next.track) saved.track = trackById(saved.track.id);
    const size = FIELD_SIZES.find((f) => f === saved.config.fieldSize);
    if (size) setFieldSize(size);
    setDifficulty(saved.config.difficulty);
    setTrack(saved.track);
    race = saved;
    fresh = false;
    snapshot();
    running = true;
    paused = false;
    pauseBtn.hidden = false;
    menu.hidden = true;
    hudKey = '';
    pause();
    el('paused-sub').textContent = `Picking up where you left off. ${el('paused-sub').textContent}`;
  }

  // Career.
  /** The career's next race, ready to run, or null outside a career race. */
  function careerRace(): RaceState | null {
    if (!career || !careerGoal) return null;
    const next = raceSetup(career);
    if (!next) return null;
    careerGoal = next.goal;
    setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    return createRace(next.config);
  }
  /** Run the career's next race, from the hub or home. */
  function raceCareer() {
    if (!career) return;
    const next = raceSetup(career);
    if (!next) return;
    careerGoal = next.goal;
    hub.setNotice('');
    hubCard.hidden = true;
    homeCard.hidden = true;
    setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    race = createRace(next.config);
    fresh = true;
    start();
  }
  const hub = createHubView(hubCard, {
    race: raceCareer,
    back() {
      hubCard.hidden = true;
      showHome();
    },
    newCareer() {
      hubCard.hidden = true;
      openNewCareer();
    },
    upgrade(key) {
      if (!career) return;
      const bought = upgradeShop(career.shop, career.money, key, career.year);
      if (!bought) return;
      career = { ...career, shop: bought.shop, money: bought.money };
      saveCareer(store, career);
      renderHub();
    },
    sign(deal) {
      if (!career) return;
      career = signSponsor(career, deal);
      saveCareer(store, career);
      applyCar();
      renderHub();
    },
    pickGoal(level) {
      if (!career) return;
      career = pickGoal(career, level);
      saveCareer(store, career);
      renderHub();
    },
    pickSponsor(deal) {
      if (!career) return;
      career = signSponsor(career, deal);
      saveCareer(store, career);
      applyCar();
      if (tourNext) {
        // A new career: home, then the guided tour.
        tourNext = false;
        hub.setTab('race');
        showHome();
        tour.start();
        return;
      }
      const yrs = deal.seasons === 1 ? '1 season' : `${deal.seasons} seasons`;
      hub.setNotice(
        `${deal.sponsor.name} signed for ${yrs}. They paint your car from this race on.`,
      );
      hub.setTab('race');
      renderHub();
    },
    hire(chief) {
      if (!career) return;
      career = hireChief(career, chief);
      saveCareer(store, career);
      renderHub();
    },
    refreshHires() {
      if (!career) return;
      const next = refreshHires(career);
      if (!next) return;
      career = next;
      saveCareer(store, career);
      renderHub();
    },
    open(tab) {
      hub.setTab(tab);
      renderHub();
    },
    nextSeason(pick, number) {
      if (!career) return;
      const closed = closeSeason(career, pick, number);
      career = closed.career;
      saveCareer(store, career);
      const r = closed.report;
      const lost = [
        ...r.dropped.map(
          (k) =>
            `${k === 'fanZone' ? 'Fan zone' : `${k[0]?.toUpperCase()}${k.slice(1)} shop`} lost a level`,
        ),
        ...r.down.map((k) => `${RATING_LABELS[k]} dropped half a star`),
      ];
      const moved = pick?.state === 'wants';
      const yrs = (n: number) => `${n} season${n === 1 ? '' : 's'}`;
      const start = moved
        ? `Welcome to ${pick.teamName} in the ${pick.seriesName}: ${yrs(pick.seasons)}${pick.salary > 0 ? ` at ${money(pick.salary)} a season` : ''}${pick.bonus > 0 ? `, ${money(pick.bonus)} signing bonus` : ''}, and you run the ${career.number}.`
        : pick?.state === 'resign'
          ? `You re-signed with ${pick.teamName} for ${yrs(pick.seasons)}${pick.salary > 0 ? ` at ${money(pick.salary)} a season` : ''}${pick.bonus > 0 ? `, ${money(pick.bonus)} bonus` : ''}. Season ${career.year} begins.`
          : `Season ${career.year} begins.`;
      const losses =
        lost.length > 0
          ? ` ${lost.join('. ')}.`
          : moved
            ? ''
            : ' Nothing wore down over the winter.';
      hub.setNotice(`${start}${losses} Sign your sponsor deals before the first race.`);
      // A sponsor deal that ran out: pick the next one right after the team.
      hub.setTab(career.sponsor ? 'race' : 'sponsor');
      renderHub();
    },
  });
  /** The guided tour starts once a new career's sponsor is signed. */
  let tourNext = false;
  function startCareer(who: Identity) {
    const seed = (Date.now() ^ (performance.now() * 1000)) >>> 0;
    career = newCareer(seed, difficulty, raceLength, who);
    saveCareer(store, career);
  }

  // New career: welcome, name, face and team, the signing news, then the tour.
  const newCareerView = createNewCareerView(newCareerCard, {
    back: showHome,
    done(who) {
      startCareer(who);
      // Step 2 of the signing: a sponsor, then home and the tour.
      tourNext = true;
      hub.setTab('sponsor');
      openHub();
    },
  });
  function openNewCareer() {
    menu.hidden = true;
    homeCard.hidden = true;
    hubCard.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    pausedCard.hidden = true;
    overlay.hidden = false;
    newCareerCard.hidden = false;
    applyCar();
    newCareerView.open();
  }
  const tour = createTourView(el('game'), {
    screen() {
      if (overlay.hidden || running) return null;
      if (!homeCard.hidden) return 'home';
      if (!hubCard.hidden && career) return hub.tab;
      return null;
    },
    ended() {},
  });

  // Home: the screen the game opens on, and where every Back and Quit lands.
  const home = createHomeView(homeCard, {
    race: raceCareer,
    learn() {
      homeCard.hidden = true;
      tutorial = createTutorial();
      fresh = false;
      start();
    },
    newCareer: openNewCareer,
    open(tile) {
      homeCard.hidden = true;
      hub.setTab(tile);
      openHub();
    },
    settings: () => openSettings('home'),
    difficulty(d) {
      setDifficulty(d);
      renderHome();
    },
    length(l) {
      setRaceLength(l);
      renderHome();
    },
  });
  function renderHome() {
    applyCar();
    if (career) setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    home.render(career, {
      tutorialDone: settings.tutorialDone,
      difficulty,
      length: raceLength,
    });
    if (!homeCard.hidden) requestAnimationFrame(home.shown);
  }
  /** Where Settings was opened from, so its back arrow returns there. */
  let settingsFrom: 'home' | 'start' = 'home';
  // The start screen: the first thing the game shows, Career or Quick race.
  const startView = createStartView(startCard, {
    career: showHome,
    quick() {
      startCard.hidden = true;
      menuText();
      menu.hidden = false;
      el('btn-go').focus({ preventScroll: true });
    },
    settings: () => openSettings('start'),
  });
  function showStart() {
    menu.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    pausedCard.hidden = true;
    hubCard.hidden = true;
    newCareerCard.hidden = true;
    homeCard.hidden = true;
    applyCar();
    startView.render(career);
    startCard.hidden = false;
    overlay.hidden = false;
    startView.focus();
  }
  function showHome() {
    startCard.hidden = true;
    menu.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    pausedCard.hidden = true;
    hubCard.hidden = true;
    newCareerCard.hidden = true;
    homeCard.hidden = false;
    overlay.hidden = false;
    renderHome();
  }

  /** The sponsor paints the player's car: the signed one, or the house sponsor before a career. */
  function applyCar() {
    setPlayerCar(
      career ? (career.sponsor ? sponsorLook(career.sponsor.sponsor) : NO_SPONSOR) : HOUSE_SPONSOR,
      career ? career.number : settings.number,
      career ? teamSeat(career.contract.seriesId, career.contract.teamId) : null,
    );
  }
  applyCar();
  function renderHub() {
    applyCar();
    hub.render(career, difficulty, raceLength);
  }
  function openHub() {
    menu.hidden = true;
    homeCard.hidden = true;
    newCareerCard.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    pausedCard.hidden = true;
    // The hub shows numbers and names from the career's series.
    if (career) setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    renderHub();
    hubCard.hidden = false;
    overlay.hidden = false;
  }

  /** Results of a career race: the finish, points, money, and what changed. */
  function careerResults(pos: number, out: boolean, r: RaceReport) {
    setPushHeld(false);
    setBrakeHeld(false);
    running = false;
    pauseBtn.hidden = true;
    const st = race.stats;
    const ord = (n: number) =>
      `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
    const tiles: [string, string, string][] = [
      ['Points', `+${r.points}`, `${ord(r.pointsPosition)} in the standings`],
      ['Laps led', String(st.lapsLed), `${st.passes} ${st.passes === 1 ? 'pass' : 'passes'}`],
      ['Prize', money(r.prize), costsLine(r)],
      ['Sponsor', money(r.sponsor), r.goalMet ? 'Goal met' : 'Goal missed'],
    ];
    const notes: string[] = [];
    if (r.up.length > 0)
      notes.push(`Up half a star: ${r.up.map((k) => RATING_LABELS[k]).join(', ')}.`);
    if (r.down.length > 0)
      notes.push(`Down half a star: ${r.down.map((k) => RATING_LABELS[k]).join(', ')}.`);
    notes.push(`${r.fans >= 0 ? '+' : ''}${r.fans.toLocaleString('en-US')} fans.`);
    if (r.newRivals.length > 0)
      notes.push(
        `New ${r.newRivals.length === 1 ? 'rival' : 'rivals'}: ${r.newRivals.map((n) => `#${n}`).join(', ')}.`,
      );
    results.innerHTML = '';
    const big = document.createElement('p');
    big.className = 'big px';
    big.textContent = `P${pos}`;
    const h = document.createElement('h2');
    h.className = 'px';
    h.textContent = out ? 'Too much damage. Your race is over.' : finishLine(pos);
    const p = document.createElement('p');
    p.textContent = notes.join(' ');
    const head = document.createElement('div');
    head.className = 'result-head';
    const words = document.createElement('div');
    words.append(h, p);
    head.append(big, words);
    const stats = document.createElement('dl');
    stats.className = 'stats';
    for (const [label, value, note] of tiles) {
      const tile = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.className = 'px';
      dd.textContent = value;
      const small = document.createElement('small');
      small.textContent = note;
      tile.append(dt, dd, small);
      stats.append(tile);
    }
    const go = document.createElement('button');
    go.className = 'go px';
    go.textContent = 'Continue';
    go.onclick = () => {
      race = newRace();
      snapshot();
      hudKey = '';
      hub.setTab('race');
      showHome();
    };
    results.append(head, stats, go);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    go.focus({ preventScroll: true });
  }

  // Input.
  function live() {
    return running && !paused;
  }
  function setPushHeld(down: boolean) {
    push.classList.toggle('on', down && live());
    if (live()) setPush(race, down);
  }
  function setBrakeHeld(down: boolean) {
    brake.classList.toggle('on', down && live());
    if (live()) setBrake(race, down);
  }
  function shift(dir: -1 | 1) {
    if (live()) shiftLane(race, dir);
  }
  function setDifficulty(d: Difficulty) {
    difficulty = d;
    settings.difficulty = d;
    saveSettings(store, settings);
    document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.difficulty === d));
    });
    if (!running) {
      race = newRace();
      snapshot();
      menuText();
    }
    hudKey = '';
  }

  for (const [b, d] of [
    [low, -1],
    [high, 1],
  ] as const) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      shift(d);
    });
    b.addEventListener('click', (e) => {
      if (e.detail === 0) shift(d); // keyboard activation
    });
  }
  // Gas and Brake are hold buttons.
  for (const [b, set] of [
    [push, setPushHeld],
    [brake, setBrakeHeld],
  ] as const) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // Capture can fail if the pointer is already gone; holding still works.
      }
      set(true);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      b.addEventListener(ev, () => set(false));
    }
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // iOS shows its text magnifier on a long press unless the touch itself is
  // cancelled; pointer events still fire, so holds keep working.
  for (const b of [low, high, push, brake]) {
    b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }
  window.addEventListener('blur', () => {
    setPushHeld(false);
    setBrakeHeld(false);
  });
  pauseBtn.addEventListener('click', pause);
  el('btn-resume').addEventListener('click', resume);
  el('btn-restart').addEventListener('click', start);
  el('btn-quit').addEventListener('click', quit);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  window.addEventListener('pagehide', pause);
  onBackground(pause);
  // Browsers only start sound after a tap or key press.
  window.addEventListener('pointerdown', () => audio.unlock());
  /** Keys typed into a text field (the driver's name) aren't race controls. */
  const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement;
  window.addEventListener('keydown', (e) => {
    audio.unlock();
    if (typing(e)) return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (paused) resume();
      else pause();
      return;
    }
    if (paused) return;
    if (e.key === ' ') {
      if (running) {
        e.preventDefault();
        setPushHeld(true);
      }
      return;
    }
    if (e.key === 'Shift' || e.key === 's' || e.key === 'S') {
      if (running) setBrakeHeld(true);
      return;
    }
    if (e.repeat) return;
    if (['ArrowLeft', 'ArrowDown', 'a', 'A'].includes(e.key)) {
      if (running) e.preventDefault();
      shift(-1);
    } else if (['ArrowRight', 'ArrowUp', 'd', 'D'].includes(e.key)) {
      if (running) e.preventDefault();
      shift(1);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') setPushHeld(false);
    if (e.key === 'Shift' || e.key === 's' || e.key === 'S') setBrakeHeld(false);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((b) => {
    b.addEventListener('click', () =>
      setDifficulty(
        b.dataset.difficulty === 'legend'
          ? 'legend'
          : b.dataset.difficulty === 'pro'
            ? 'pro'
            : 'rookie',
      ),
    );
  });
  function menuText() {
    el('menu-title').textContent = track.name;
    if (!settings.tutorialDone) {
      el('menu-sub').textContent = 'New here? A short race teaches you the controls.';
      return;
    }
    el('menu-sub').textContent =
      `${lapsFor(track, raceLength)} laps of ${track.miles} mi. ${FIELD_WORDS[fieldSize]} cars, you start P${race.playerIndex + 1}.`;
  }
  const KIND_WORDS = {
    short: 'Short track',
    intermediate: 'Intermediate',
    superspeedway: 'Superspeedway',
  };
  /**
   * The track menu: a button per kind, each showing the track picked for that
   * kind. Tap a kind to race it; tap it again for the next track of that kind
   * (the picked button's arrow says so).
   */
  const byKind = (kind: TrackKind) => TRACKS.filter((t) => t.kind === kind);
  const kindPick: Record<TrackKind, Track> = {
    short: byKind('short')[0] ?? track,
    intermediate: byKind('intermediate')[0] ?? track,
    superspeedway: byKind('superspeedway')[0] ?? track,
  };
  kindPick[track.kind] = track;
  function kindButtons() {
    document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => {
      const kind = b.dataset.kind as TrackKind;
      const t = kindPick[kind];
      const list = byKind(kind);
      b.setAttribute('aria-pressed', String(kind === track.kind));
      b.innerHTML = '';
      const name = document.createElement('b');
      name.className = 'px';
      name.textContent = KIND_WORDS[kind];
      const about = document.createElement('span');
      const short = t.name.replace(
        / (Motor |International )?(Speedway|Raceway|Superspeedway)$/,
        '',
      );
      // The picked kind shows an arrow: tap again for its next track.
      about.textContent = kind === track.kind && list.length > 1 ? `${short} ›` : short;
      b.append(name, about);
    });
  }
  function setTrack(t: Track) {
    track = t;
    kindPick[t.kind] = t;
    settings.trackId = t.id;
    saveSettings(store, settings);
    kindButtons();
    if (!running) {
      race = newRace();
      snapshot();
    }
    menuText();
    hudKey = '';
  }
  document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => {
    b.addEventListener('click', () => {
      const kind = b.dataset.kind as TrackKind;
      const list = byKind(kind);
      const t = kindPick[kind];
      // Already on this kind: move on to its next track.
      const next = track.kind === kind ? (list[(list.indexOf(t) + 1) % list.length] ?? t) : t;
      setTrack(next);
    });
  });
  kindButtons();
  function setRaceLength(l: RaceLength) {
    raceLength = l;
    settings.raceLength = l;
    saveSettings(store, settings);
    document.querySelectorAll<HTMLButtonElement>('[data-length]').forEach((o) => {
      o.setAttribute('aria-pressed', String(o.dataset.length === l));
    });
    if (!running) {
      race = newRace();
      snapshot();
    }
    menuText();
    hudKey = '';
  }
  document.querySelectorAll<HTMLButtonElement>('[data-length]').forEach((b) => {
    b.addEventListener('click', () => {
      const l = b.dataset.length;
      setRaceLength(l === 'medium' || l === 'long' ? l : 'short');
    });
  });
  function setFieldSize(n: FieldSize) {
    fieldSize = n;
    settings.fieldSize = n;
    saveSettings(store, settings);
    document.querySelectorAll<HTMLButtonElement>('[data-field]').forEach((o) => {
      o.setAttribute('aria-pressed', String(Number(o.dataset.field) === n));
    });
    if (!running) {
      race = newRace();
      snapshot();
    }
    menuText();
    hudKey = '';
  }
  document.querySelectorAll<HTMLButtonElement>('[data-field]').forEach((b) => {
    b.addEventListener('click', () => {
      const n = Number(b.dataset.field);
      setFieldSize(FIELD_SIZES.find((f) => f === n) ?? 10);
    });
  });

  // Settings: saved on change, applied to the page and the renderer.
  function applySettings() {
    const root = el('game');
    root.classList.toggle('lefty', settings.leftHanded);
    root.classList.toggle('calm', settings.reducedMotion);
    root.classList.toggle('cb', settings.colorBlind);
    root.classList.toggle('large-text', settings.largeText);
    audio.setSound(settings.sound);
    audio.setHaptics(settings.haptics);
    renderer.setOptions({
      reducedMotion: settings.reducedMotion,
      colorBlind: settings.colorBlind,
    });
    hudKey = '';
  }
  function settingsState(): SettingsState {
    return {
      career,
      difficulty: career ? career.difficulty : difficulty,
      length: career ? career.length : raceLength,
      fromStart: settingsFrom === 'start',
      toggles: {
        sound: settings.sound,
        haptics: settings.haptics,
        leftHanded: settings.leftHanded,
        reducedMotion: settings.reducedMotion,
        colorBlind: settings.colorBlind,
        largeText: settings.largeText,
      },
    };
  }
  /** Change the career's race options, or the ones a new career starts on. */
  function careerOptions(opts: { difficulty?: Difficulty; length?: RaceLength }) {
    if (career) {
      career = setRaceOptions(career, opts);
      saveCareer(store, career);
    } else {
      if (opts.difficulty) setDifficulty(opts.difficulty);
      if (opts.length) setRaceLength(opts.length);
    }
    settingsView.render(settingsState());
  }
  const settingsView = createSettingsView(settingsCard, {
    back: () => (settingsFrom === 'start' ? showStart() : showHome()),
    mainMenu: showStart,
    difficulty: (d) => careerOptions({ difficulty: d }),
    length: (l) => careerOptions({ length: l }),
    toggle(key) {
      settings[key] = !settings[key];
      saveSettings(store, settings);
      applySettings();
      settingsView.render(settingsState());
    },
    restart() {
      // A career race saved mid-race goes with the career.
      if (career && careerGoal && !running) clearSavedRace(store);
      careerGoal = null;
      career = null;
      clearCareer(store);
      hub.setNotice('');
      hub.setTab('race');
      openNewCareer();
    },
    newCareer: openNewCareer,
    tour() {
      showHome();
      tour.start();
    },
    tutorial() {
      settingsCard.hidden = true;
      tutorial = createTutorial();
      fresh = false;
      start();
    },
  });
  function openSettings(from: 'home' | 'start' = 'home') {
    settingsFrom = from;
    startCard.hidden = true;
    menu.hidden = true;
    homeCard.hidden = true;
    hubCard.hidden = true;
    results.hidden = true;
    pausedCard.hidden = true;
    newCareerCard.hidden = true;
    overlay.hidden = false;
    settingsCard.hidden = false;
    settingsView.open(settingsState());
  }
  el('btn-menu-back').addEventListener('click', showStart);
  applySettings();
  setDifficulty(difficulty);
  setFieldSize(fieldSize);
  setTrack(track);
  setRaceLength(raceLength);
  resumeSaved();
  if (!running) showStart();
  // C cycles the camera distance (a testing aid while the distance is being picked).
  window.addEventListener('keydown', (e) => {
    if (typing(e) || (e.key !== 'c' && e.key !== 'C')) return;
    const names = Object.keys(CAMERAS) as CameraName[];
    camera = names[(names.indexOf(camera) + 1) % names.length] ?? DEFAULT_CAMERA;
    renderer.setCamera(camera);
    showCallout(`Camera: ${camera}`, 1);
  });
  el('btn-go').addEventListener('click', () => {
    // The first time, the main button runs the tutorial.
    if (!settings.tutorialDone) tutorial = createTutorial();
    fresh = false;
    start();
  });
  goLabel();

  // Dev builds only: jump to any screen, for layout checks and screenshots.
  if (import.meta.env.DEV) {
    Object.assign(window, {
      chaseDev: {
        start: showStart,
        home: showHome,
        newCareer: openNewCareer,
        settings: () => openSettings('home'),
        quick() {
          showStart();
          startCard.hidden = true;
          menuText();
          menu.hidden = false;
        },
        hub(tab: HubTab) {
          showHome();
          homeCard.hidden = true;
          hub.setTab(tab);
          openHub();
        },
        /** Ends the running race where it stands. */
        finishNow() {
          finish(position(race, playerCar(race)), false);
        },
      },
    });
  }

  // Menu taps: a short tick on every enabled button outside the race controls.
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest('button');
    if (!b || b.disabled || b.closest('.cluster')) return;
    audio.ui(
      b.classList.contains('ghost') && /back|quit/i.test(b.textContent ?? '') ? 'back' : 'tap',
    );
  });
  /** Distances to the other cars, reused every frame for the pack's engine sound. */
  const gaps: number[] = [];
  // Frame budget: drops the render resolution on phones that can't hold 60 fps.
  const budget = createBudget();
  // ?fps shows a small readout: frames per second, frame time and render scale.
  const fpsBox = new URLSearchParams(location.search).has('fps')
    ? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'fps' }))
    : null;
  let fpsFrames = 0;
  let fpsSince = performance.now();

  // Frame loop: whole 60 Hz sim ticks, then draw between the last two.
  let last = performance.now();
  function frame(t: number) {
    const elapsed = Math.max(0, (t - last) / 1000);
    last = t;
    if (fpsBox) {
      fpsFrames++;
      if (t - fpsSince >= 500) {
        const fps = (fpsFrames * 1000) / (t - fpsSince);
        fpsBox.textContent = `${fps.toFixed(0)} fps · ${budget.avg.toFixed(1)} ms · ${budgetScale(budget)}x · ${race.cars.length} cars`;
        fpsFrames = 0;
        fpsSince = t;
      }
    }
    let alpha = 1;
    if (live()) {
      const a = advance(loop, elapsed, tuning.SIM_DT);
      for (let i = 0; i < a.steps && running; i++) {
        snapshot();
        step(race);
        handleEvents();
      }
      alpha = running ? a.alpha : 1;
      updateTip();
    }
    if (live()) {
      const me = playerCar(race);
      const lap = race.track.length;
      gaps.length = 0;
      for (const c of race.cars) {
        if (c === me) continue;
        const d = c.s - me.s;
        gaps.push(d - lap * Math.round(d / lap));
      }
      audio.engine(me.v / tuning.BASE_SPEED, race.push, packLevel(gaps));
    } else audio.idle();
    if (sayTimer > 0 && (sayTimer -= elapsed) <= 0) say.classList.remove('on');
    renderer.draw({ race, prevS, prevLane, alpha, dt: elapsed, now: t });
    updateHud();
    board.update(race);
    // The screen stays on while a race is running, and may sleep in the menus.
    keepAwake(live());
    if (live() && addFrame(budget, elapsed * 1000, performance.now() - t)) {
      renderer.setScale(budgetScale(budget));
    }
    requestAnimationFrame(frame);
  }
  snapshot();
  requestAnimationFrame(frame);
}
