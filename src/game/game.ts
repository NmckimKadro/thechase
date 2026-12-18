/**
 * The game: the start screen, the career's screens, the quick race menu, the
 * race (the 3D chase view in `src/chase/`) and the results. It builds each
 * race's plan, hands it to the race screen and scores what comes back.
 */
import { goalWords } from '../career/owner';
import { stepSetup } from '../ui/setup';
import {
  startingGrid,
  type Difficulty,
  type GridEntry,
  type RaceConfig,
  type RaceResult,
  type Track,
  chiefQuality,
  setupMatters,
} from '../sim';
import {
  DRIVERS,
  fieldFor,
  PLAYER,
  carNumber,
  driverByNumber,
  type Driver,
  setActiveRoster,
  setPlayerCar,
  HOUSE_SPONSOR,
  NO_SPONSOR,
  activeBody,
} from '../data/roster';
import { trackById } from '../data/tracks';
import { classTrack } from '../data/car-class';
import {
  cycle,
  DIFFICULTIES,
  gridTeam,
  LENGTHS,
  quickDriver,
  quickRoster,
  quickSeries,
  stepDriver,
  stepSeries,
  stepTrack,
} from '../ui/quick';
import { createQuickView } from './quick-view';
import { createChaseScreen, type ChaseRun } from '../chase/screen';
import type { ChaseRace } from '../chase/sim';
import { resultAt, resultOf, runFor } from '../chase/plan';
import { paceLine, runOf, type RunRecord, type ViewStats } from '../chase/run-log';
import { saveRun } from './run-log-save';
import { sponsorLivery } from '../render/cars';
import { lapsFor, type RaceLength } from '../data/race-length';
import { earningsFor, money } from '../data/purse';
import { finishLine } from '../ui/results';
import { TUTORIAL_RACE } from '../ui/chase-lessons';
import { createAudio } from '../audio/audio';
import {
  aiTraitsWithCars,
  closeSeason,
  ownerOf,
  hireChief,
  refreshHires,
  answerInterview,
  askBeforeRace,
  preRaceFor,
  finishRace,
  newCareer,
  raceSetup,
  setRaceOptions,
  signSponsor,
  pickGoal,
  pickSetup,
  pickBalance,
  seriesOf,
  type Career,
  type RaceReport,
} from '../career/career';
import { upgradeShop } from '../career/facilities';
import { sponsorLook, type SponsorGoal } from '../career/sponsor';
import { costsLine, RATING_LABELS } from '../ui/hub';
import { balanceNote } from '../ui/balance';
import { clearCareer, loadCareer, saveCareer } from './career-save';
import { createSettingsView, type SettingsState } from './settings-view';
import { createHubView } from './hub-view';
import type { HubTab } from '../ui/hub';
import { createHomeView } from './home-view';
import { createStartView, type StartSide } from './start-view';
import { createNewCareerView } from './new-career-view';
import { createInterviewView } from './interview-view';
import { streakNote } from '../ui/home';
import {
  INTERVIEW,
  interviewFor,
  preRaceInterview,
  type BigWeekend,
  type InterviewContext,
  type PointsNote,
} from '../career/interview';
import { createTourView } from './tour-view';
import { showCoins } from './coin';
import type { Identity } from '../career/identity';
import { teamSeat } from '../career/contracts';
import { keepAwake, onBackground } from '../platform/device';
import { addRace, type SkillChange, type SkillProfile } from '../skill/skill';
import {
  createCrew,
  fetchBoards,
  hello,
  joinCrew,
  leaveCrew,
  loadOnline,
  OnlineError,
  addWeekRun,
  postRun,
  postWeek,
  saveOnline,
  syncSkill,
  type Online,
  type WeekBest,
} from '../online/client';
import { beats, weekIndex, weekOpen } from '../online/week';
import {
  crewPlace,
  myWeekLine,
  weekLeft,
  weeklyRace,
  weeklyTitle,
  WEEKLY_DIFFICULTY,
  WEEKLY_LENGTH,
  type WeeklyRace,
} from '../ui/weekly';
import { cleanText, normalCode } from '../online/shared';
import { boardAge, crewRecordBanner, crewRows, skillCard } from '../ui/crew';
import { createCrewView, type CrewMode, type CrewState, type WeekView } from './crew-view';
import { loadSkill, saveSkill } from './skill-save';
import { bestBanner, skillNote, type RecordBanner } from '../ui/skill-words';
import {
  deviceStore,
  FIELD_SIZES,
  loadSettings,
  saveSettings,
  type FieldSize,
  type Settings,
} from './settings';

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e as T;
}

export function startGame(): void {
  const overlay = el('overlay');
  showCoins(overlay);
  const menu = el('menu');
  const results = el('results');
  const hubCard = el('hub');
  const homeCard = el('home');
  const startCard = el('start');
  const crewCard = el('crew');
  const newCareerCard = el('newcareer');
  const interviewCard = el('interview');
  const settingsCard = el('settings');
  const store = deviceStore();
  const settings: Settings = loadSettings(
    store,
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const audio = createAudio();
  /** The race itself: the 3D chase view. It paints each car from the active roster. */
  const chase = createChaseScreen(document.body, {
    audio,
    look(num) {
      const d = num === PLAYER.number ? PLAYER : driverByNumber(num);
      if (!d) return undefined;
      const l = sponsorLivery(d.sponsor);
      return {
        primary: l.primary,
        secondary: l.secondary,
        num: carNumber(num),
        name: d.sponsor.name,
        logo: l.logo ?? 'star',
        driver: d === PLAYER ? myRaceName() : d.last,
      };
    },
  });
  let difficulty: Difficulty = settings.difficulty;
  let fieldSize: FieldSize = settings.fieldSize;
  let track: Track = trackById(settings.trackId);
  let raceLength: RaceLength = settings.raceLength;
  /** True while `plan` is the one the menu shows (its grid hasn't been raced yet). */
  let fresh = false;
  /** The race the menu shows, or the one about to run. */
  let plan: RaceConfig = newRace();
  /** Learn to drive is on: the next race runs the lessons. */
  let lessons = false;
  /** The career on this device, if one has started. */
  let career: Career | null = loadCareer(store);
  /** Set while the race on track is the career's next race: its sponsor goal. */
  let careerGoal: SponsorGoal | null = null;
  /** Set while the race on track is the weekly crew race. */
  let weekly: WeeklyRace | null = null;

  /** The Learn to drive race: Rookie at Sunflower Speedway, a small field, you start at the back. */
  function tutorialPlan(): RaceConfig {
    const ai = fieldFor(TUTORIAL_RACE.fieldSize);
    setActiveRoster(DRIVERS);
    applyCar();
    return {
      seed: 2026,
      difficulty: TUTORIAL_RACE.difficulty,
      laps: TUTORIAL_RACE.laps,
      track: trackById(TUTORIAL_RACE.trackId),
      playerSlot: TUTORIAL_RACE.playerSlot,
      aiNumbers: ai.map((d) => d.number),
      aiTraits: ai.map((d) => ({ rating: d.rating, style: d.style })),
    };
  }

  function goLabel() {
    el('btn-go').textContent = settings.tutorialDone ? 'Roll to green' : 'Learn to drive';
    menuText();
  }

  function endTutorial() {
    lessons = false;
    settings.tutorialDone = true;
    saveSettings(store, settings);
    goLabel();
  }

  function finishTutorial(pos: number) {
    endTutorial();
    results.innerHTML = '';
    // A win gets its moment: the card goes gold under a checkered band.
    results.classList.toggle('won', pos === 1);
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
      lessons = true;
      start();
    };
    row.append(menuBtn, again);
    results.append(head, row);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    menuBtn.focus({ preventScroll: true });
  }

  function newRace(): RaceConfig {
    // The seed comes from the clock here, outside the sim; the race itself is deterministic.
    const seed = (Date.now() ^ (performance.now() * 1000)) >>> 0;
    // The grid comes from ratings, not qualifying. Until the career has teams,
    // a driver's team rating follows their stars, and yours is mid-pack.
    // You take the picked driver's car; the rest of the field is the best of
    // their series, and each car's team shops set its grid spot.
    const series = quickSeries(settings.quickSeries);
    const me = quickDriver(series, settings.quickDriver);
    const ai = quickRoster(series, me.number, fieldSize);
    const entries: GridEntry[] = [
      { team: gridTeam(series, me), stars: me.rating },
      ...ai.map((d) => ({ team: gridTeam(series, d), stars: d.rating })),
    ];
    const order = startingGrid(entries, seed);
    const aiInOrder = order.filter((i) => i > 0).map((i) => ai[i - 1] ?? PLAYER);
    fresh = true;
    applyQuickCar();
    return {
      seed,
      difficulty,
      laps: lapsFor(classTrack(track, series.carClass), raceLength),
      track: classTrack(track, series.carClass),
      playerSlot: order.indexOf(0),
      aiNumbers: aiInOrder.map((d) => d.number),
      aiTraits: aiTraitsWithCars(
        aiInOrder,
        aiInOrder.map((d) => gridTeam(series, d)),
      ),
      // A 3-star crew chief sets up a quick-race car.
      ...(setupMatters(track)
        ? { setup: { step: settings.quickSetup, quality: chiefQuality(3) } }
        : {}),
    };
  }

  /** The weekly race's grid: the same for everyone, from the week's seed. */
  function weeklyGrid(w: WeeklyRace): number[] {
    const entries: GridEntry[] = [
      { team: gridTeam(w.series, w.driver), stars: w.driver.rating },
      ...w.field.map((d) => ({ team: gridTeam(w.series, d), stars: d.rating })),
    ];
    return startingGrid(entries, w.seed);
  }
  /** You in the week's car, the rest of its series around you. */
  function applyWeeklyCar(w: WeeklyRace) {
    setActiveRoster(
      w.series.drivers.filter((d: Driver) => d !== w.driver),
      w.series.carClass.id,
    );
    setPlayerCar(w.driver.sponsor, w.driver.number);
  }
  function weeklyPlan(w: WeeklyRace): RaceConfig {
    const order = weeklyGrid(w);
    const aiInOrder = order.filter((i) => i > 0).map((i) => w.field[i - 1] ?? PLAYER);
    const t = classTrack(w.track, w.series.carClass);
    applyWeeklyCar(w);
    return {
      seed: w.seed,
      difficulty: WEEKLY_DIFFICULTY,
      laps: lapsFor(t, WEEKLY_LENGTH),
      track: t,
      playerSlot: order.indexOf(0),
      aiNumbers: aiInOrder.map((d) => d.number),
      aiTraits: aiTraitsWithCars(
        aiInOrder,
        aiInOrder.map((d) => gridTeam(w.series, d)),
      ),
    };
  }

  function start() {
    audio.unlock();
    enterFullscreen();
    // Race the grid the menu showed; "Race again" gets a new one.
    if (!fresh)
      plan = lessons ? tutorialPlan() : (careerPlan() ?? (weekly ? weeklyPlan(weekly) : newRace()));
    // A quick race: the menu's screens may have swapped the roster and your car since.
    else if (weekly) applyWeeklyCar(weekly);
    else if (!lessons && !careerGoal) applyQuickCar();
    fresh = false;
    overlay.hidden = true;
    homeCard.hidden = true;
    newCareerCard.hidden = true;
    interviewCard.hidden = true;
    runId = newRunId();
    chase.run(chaseRun(), {
      done: chaseDone,
      quit(cr, view) {
        if (cr) logRun(cr, 'quit', view);
        chase.close();
        quit();
      },
      // The race log goes out lap by lap, so a race left early still counts.
      lap: (cr, view) => logRun(cr, 'live', view),
      left(cr, view) {
        if (cr) logRun(cr, 'quit', view);
        runId = newRunId();
      },
      // A career race is run once: no restarting it for a better finish.
      ...(careerGoal ? {} : { restart: chaseRun }),
      quitLabel: careerGoal ? 'Back to career' : lessons ? 'Quit to home' : 'Quit to menu',
    });
  }

  // Checks without hands: `?bot` drives your car, `?laps=2` shortens the race.
  const query = new URLSearchParams(location.search);
  const DEV_BOT = query.has('bot');
  const DEV_LAPS = Math.max(0, Math.floor(Number(query.get('laps')) || 0));
  /** The race for the plan: its track, field, grid and laps, your car and the series' body. */
  function chaseRun(): ChaseRun {
    const heated =
      careerGoal && career ? career.fans.rivals.filter((r) => r.heated).map((r) => r.num) : [];
    // A rival who fired back in the press is a little faster too.
    const run = runFor(plan, { playerNum: PLAYER.number, heated, heat: INTERVIEW.heatStars });
    return {
      ...run,
      laps: lessons ? TUTORIAL_RACE.laps : DEV_LAPS || plan.laps,
      cautions: !lessons && run.cautions,
      ...(lessons ? { lessons: true } : {}),
      body: activeBody(),
      bot: DEV_BOT,
    };
  }

  /** The race is over: score it. */
  function chaseDone(cr: ChaseRace, view: ViewStats) {
    chaseAdjusted = cr.adjusted;
    chaseLap = cr.t.len;
    chaseTop = cr.t.vmax;
    logRun(cr, 'done', view);
    chase.close();
    finish(resultOf(cr, plan));
  }
  /** Rounds your setup was changed under cautions in the last chase race (Legend career). */
  let chaseAdjusted = 0;
  /** The last race's log entry, for the results' pace line. */
  let lastRun: RunRecord | null = null;
  /** This race's id in the race log: the same through its live, quit or done copies. */
  let runId = '';
  const newRunId = () =>
    `r-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  /**
   * Keep the race in the race log, on the device and online: after every lap
   * (live), when it is left early (quit) and at the flag (done). Not lessons;
   * hands-free runs aren't posted.
   */
  function logRun(cr: ChaseRace, state: RunRecord['state'], view: ViewStats) {
    if (state === 'done') lastRun = null;
    if (lessons) return;
    const inCareer = !!(career && careerGoal);
    const run = runOf(cr, {
      id: runId,
      state,
      view,
      day: new Date().toISOString().slice(0, 10),
      series:
        inCareer && career
          ? career.seriesId
          : weekly
            ? weekly.series.id
            : quickSeries(settings.quickSeries).id,
      level: plan.difficulty,
      where: inCareer ? 'career' : weekly ? 'weekly' : 'quick',
      build: typeof __BUILD__ === 'string' ? __BUILD__ : 'dev',
      start: plan.playerSlot + 1,
      stars: (num) => driverByNumber(num)?.rating ?? 3,
    });
    if (state === 'done') lastRun = run;
    // A race left before a lap was timed says nothing.
    if (state !== 'done' && run.lapTimes.length === 0) return;
    if (state !== 'live') saveRun(store, run);
    // Best effort: offline or no database just means this one isn't posted.
    if (!DEV_BOT) postRun(online, run).catch(() => undefined);
  }
  /** The last race's lap length and top speed, for the results' mph. */
  let chaseLap = 0;
  let chaseTop = 1;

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

  function finish(r: RaceResult) {
    const pos = r.position;
    const out = r.out;
    if (lessons) {
      finishTutorial(pos);
      return;
    }
    const skill = rateSkill(r, !!(career && careerGoal));
    const banner = bestBanner(skill, r.config.track.name);
    if (career && careerGoal) {
      const done = finishRace(career, r, careerGoal, chaseAdjusted);
      chaseAdjusted = 0;
      career = done.career;
      careerGoal = null;
      saveCareer(store, career);
      careerResults(r, done.report, skill, banner);
      return;
    }
    if (weekly) {
      weeklyResults(weekly, r, skill, banner);
      return;
    }
    const startPos = r.config.playerSlot + 1;
    const moved =
      pos < startPos
        ? `Gained ${startPos - pos} ${startPos - pos === 1 ? 'spot' : 'spots'}`
        : pos > startPos
          ? `Lost ${pos - startPos} ${pos - startPos === 1 ? 'spot' : 'spots'}`
          : 'Held position';
    const extra =
      r.config.difficulty !== 'rookie'
        ? ` Contact ${r.stats.contacts}, damage ${Math.round(r.damage)}%.`
        : '';
    const st = r.stats;
    const field = r.order.length;
    const pay = earningsFor(pos, field, st.lapsLed);
    const best = st.bestLap > 0 ? st.bestLap : 0;
    // The game's laps are shorter than the real thing, so show the average speed.
    const bestMph =
      best > 0 && chaseLap > 0 ? (chaseLap / best / chaseTop) * r.config.track.mph : 0;
    const tiles: [string, string, string][] = [
      ['Laps led', String(st.lapsLed), st.lapsLed > 0 ? `of ${r.laps}` : 'Lead one next time'],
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
    // A win gets its moment: the card goes gold under a checkered band.
    results.classList.toggle('won', pos === 1 && !out);
    const big = document.createElement('p');
    big.className = 'big px';
    big.textContent = `P${pos}`;
    const h = document.createElement('h2');
    h.className = 'px';
    h.textContent = out ? 'Too much damage. Your race is over.' : finishLine(pos, startPos, field);
    const p = document.createElement('p');
    p.textContent = [
      `${moved} from P${startPos}.${extra}`,
      lastRun ? paceLine(lastRun) : '',
      skillNote(skill),
    ]
      .filter(Boolean)
      .join(' ');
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
    words.append(h, ...recordBanner(banner), p);
    head.append(big, words);
    results.append(head, stats, row);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    again.focus({ preventScroll: true });
  }

  /**
   * Results of the weekly crew race: the finish, your best this week, where
   * you stand in your crew (filled in when the server answers), and Try again.
   */
  function weeklyResults(
    w: WeeklyRace,
    r: RaceResult,
    skill: SkillChange,
    banner: RecordBanner | null,
  ) {
    const pos = r.position;
    const out = r.out;
    const st = r.stats;
    const field = r.order.length;
    const best = st.bestLap > 0 ? st.bestLap : 0;
    const was = online.week && online.week.week === w.week ? online.week : null;
    keepOnline(addWeekRun(online, w.week, { finish: pos, field, bestLap: best }));
    const mine = online.week;
    const newBest = !!mine && (!was || mine.finish !== was.finish || mine.bestLap !== was.bestLap);
    const t = weeklyTitle(w);
    const weekBanner: RecordBanner | null =
      newBest && mine
        ? {
            title: was ? 'New best this week' : 'On the board this week',
            line: `${t.track}, ${t.series}.`,
            time: `P${mine.finish}`,
          }
        : null;
    const tiles: [string, string, string][] = [
      [
        'Your best',
        mine ? `P${mine.finish}` : `P${pos}`,
        mine ? `${mine.tries} ${mine.tries === 1 ? 'try' : 'tries'}` : '',
      ],
      [
        'Passes',
        String(st.passes),
        st.cautions > 0
          ? `${st.cautions} ${st.cautions === 1 ? 'caution' : 'cautions'}`
          : 'No cautions',
      ],
      ['Best lap', best > 0 ? `${best.toFixed(2)}s` : 'None', 'Breaks ties'],
      [
        'Laps led',
        String(st.lapsLed),
        st.lapsLed > 0 ? `of ${r.laps}` : weekLeft(w.week, Date.now()),
      ],
    ];
    const startPos = r.config.playerSlot + 1;
    const moved =
      pos < startPos
        ? `Gained ${startPos - pos} from P${startPos}.`
        : pos > startPos
          ? `Lost ${pos - startPos} from P${startPos}.`
          : `Held P${startPos}.`;
    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
      const e = document.createElement(tag);
      e.className = cls;
      e.textContent = text;
      return e;
    };
    const big = mk('p', 'big px', `P${pos}`);
    const h = mk(
      'h2',
      'px',
      out ? 'Too much damage. Your race is over.' : finishLine(pos, startPos, field),
    );
    const place = online.boards.map((b) => crewPlace(b, online.id)).find(Boolean);
    const p = mk(
      'p',
      'week-place',
      online.crews.length === 0
        ? `${moved} Join a crew to put it on a board.`
        : `${moved} ${place ? `You’re ${place} this week.` : 'Sending it to your crew…'}`,
    );
    const again = mk('button', 'go px', 'Try again');
    again.onclick = start;
    const boardBtn = mk('button', 'ghost px', 'Crew board');
    boardBtn.onclick = quit;
    const menuBtn = mk('button', 'ghost px', 'Menu');
    menuBtn.onclick = () => {
      weekly = null;
      quit();
      showStart();
    };
    const row = mk('div', 'row go-three');
    row.append(again, boardBtn, menuBtn);
    const stats = mk('dl', 'stats');
    for (const [label, value, note] of tiles) {
      const tile = document.createElement('div');
      tile.append(mk('dt', '', label), mk('dd', 'px', value), mk('small', '', note));
      stats.append(tile);
    }
    const head = mk('div', 'result-head');
    const words = document.createElement('div');
    words.append(h, ...recordBanner(weekBanner ?? banner), p);
    void skill;
    head.append(big, words);
    results.replaceChildren(head, stats, row);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    again.focus({ preventScroll: true });
    refreshBoards();
  }

  /** Leave the race or its results: back to the screen it was started from. */
  function quit() {
    const wasLessons = lessons;
    if (lessons) endTutorial();
    results.hidden = true;
    if (weekly) {
      // Back to the weekly race screen.
      weekly = null;
      plan = newRace();
      openCrew('week');
      return;
    }
    if (careerGoal) {
      // Back to the hub; the race waits, same grid, until it's run.
      careerGoal = null;
      plan = newRace();
      openHub();
      return;
    }
    plan = newRace();
    menuText();
    // Learn to drive is the career's first step; a quick race goes back to the start.
    if (wasLessons) showHome();
    else showStart();
  }

  // Career.
  /** The career's next race, ready to run, or null outside a career race. */
  function careerPlan(): RaceConfig | null {
    if (!career || !careerGoal) return null;
    const next = raceSetup(career);
    if (!next) return null;
    careerGoal = next.goal;
    setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    return next.config;
  }
  /** Run the career's next race, from the hub or home. */
  function raceCareer() {
    if (!career) return;
    // A big weekend: one question from the media before the race.
    if (preRaceFor(career)) {
      career = askBeforeRace(career);
      saveCareer(store, career);
      raceAfterInterview = true;
      if (openInterview()) return;
      raceAfterInterview = false;
    }
    const next = raceSetup(career);
    if (!next) return;
    careerGoal = next.goal;
    hub.setNotice('');
    hubCard.hidden = true;
    homeCard.hidden = true;
    setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    plan = next.config;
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
    pickSetup(step) {
      if (!career) return;
      career = pickSetup(career, step);
      saveCareer(store, career);
      renderHub();
    },
    pickBalance(value) {
      if (!career) return;
      career = pickBalance(career, value);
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
      const next = hireChief(career, chief);
      if (!next) return;
      career = next;
      hub.setNotice(
        `${chief.name} is your crew chief. You paid ${money(chief.salary)} for the season.`,
      );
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
    nextSeason(pick) {
      if (!career) return;
      const closed = closeSeason(career, pick);
      career = closed.career;
      saveCareer(store, career);
      const r = closed.report;
      const lost = [
        ...r.dropped.map((k) => `${k[0]?.toUpperCase()}${k.slice(1)} shop lost a level`),
        ...r.down.map((k) => `${RATING_LABELS[k]} rating slipped`),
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
      const goal = ` The owner wants ${goalWords(ownerOf(career).goal).toLowerCase()}.`;
      const letGo = r.owner.letGo ? 'Your old team let you go. ' : '';
      const buyout =
        r.buyout > 0
          ? ` Your old team paid ${money(r.buyout)} for the shop levels you bought.`
          : '';
      const chief = r.chiefLeft
        ? ` ${r.chiefLeft} left: you couldn't pay the crew chief's salary for the season.`
        : r.chiefPaid > 0
          ? ` You paid your crew chief ${money(r.chiefPaid)} for the season.`
          : '';
      hub.setNotice(
        `${letGo}${start}${buyout}${chief}${goal}${losses} Sign your sponsor deals before the first race.`,
      );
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
  // After a career race with a big moment: the reporter's question, then home.
  const interviewView = createInterviewView(interviewCard, {
    answer(index) {
      if (!career) return 'No change';
      const done = answerInterview(career, index);
      if (!done) return 'No change';
      career = done.career;
      saveCareer(store, career);
      return done.effects;
    },
    done() {
      // The pre-race question: on to the race.
      if (raceAfterInterview) {
        raceAfterInterview = false;
        raceCareer();
      } else showHome();
    },
  });
  /** The open interview was asked before the race: Continue starts it. */
  let raceAfterInterview = false;
  function openInterview(): boolean {
    const iv = career?.interview;
    if (!career || !iv) return false;
    startCard.hidden = true;
    crewCard.hidden = true;
    menu.hidden = true;
    homeCard.hidden = true;
    hubCard.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    newCareerCard.hidden = true;
    overlay.hidden = false;
    interviewCard.hidden = false;
    interviewView.open(iv, { money: money(career.money), year: `Year ${career.year}` });
    return true;
  }
  function openNewCareer() {
    startCard.hidden = true;
    crewCard.hidden = true;
    menu.hidden = true;
    homeCard.hidden = true;
    hubCard.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    overlay.hidden = false;
    newCareerCard.hidden = false;
    applyCar();
    newCareerView.open();
  }
  const tour = createTourView(el('game'), {
    screen() {
      if (overlay.hidden || chase.open) return null;
      if (!homeCard.hidden) return 'home';
      if (!hubCard.hidden && career) return hub.tab;
      return null;
    },
    ended() {},
  });

  // Home: the screen the game opens on, and where every Back and Quit lands.
  const home = createHomeView(homeCard, {
    // Race opens Next race on its Setup page first (Nolan, Dec 9); Race there
    // starts it. Superspeedways have no setup, so that shows the weekend.
    race() {
      homeCard.hidden = true;
      hub.showSetup();
      openHub();
    },
    learn() {
      homeCard.hidden = true;
      lessons = true;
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
      crewCard.hidden = true;
      quickView.reset();
      remake();
      menu.hidden = false;
      el('btn-go').focus({ preventScroll: true });
    },
    settings: () => openSettings('start'),
    crew: () => openCrew('crew'),
    boards: () => openCrew('boards'),
    week: () => openCrew('week'),
  });

  // Crew boards: who you are online, your crews and the last boards fetched.
  let online = loadOnline(store);
  /** Offline, or the server has no database yet: the start screen says so. */
  let onlineDown = false;
  let crewBusy = false;
  let crewMessage = '';
  /** Your name on the race's running order: your career driver's last name, or in a
   *  quick race the driver whose car you took. */
  function myRaceName(): string {
    if (!lessons && !weekly && !careerGoal) {
      return quickDriver(quickSeries(settings.quickSeries), settings.quickDriver).last;
    }
    const own = career?.name.last.trim() || online.name.trim().split(/\s+/).pop();
    return own || 'You';
  }
  /** Your name on the boards: what you set, else your career name. */
  function boardName(): string {
    if (online.name) return online.name;
    return career ? `${career.name.first} ${career.name.last}`.trim() : '';
  }
  function boardFace(): number {
    return career?.face ?? online.face;
  }
  function startSide(): StartSide {
    const board = online.boards[0];
    if (board) {
      return {
        kind: 'crew',
        name: board.name,
        code: board.code,
        rows: crewRows(board, online.id, 4),
        note: boardAge(online.fetchedAt, Date.now(), onlineDown),
        week: weekStrip(board),
      };
    }
    return { kind: 'skill', ...skillCard(loadSkill(store)) };
  }
  /** The start screen's weekly race strip. */
  function weekStrip(board: Online['boards'][number]): { race: string; status: string } {
    const now = Date.now();
    const w = weeklyRace(weekIndex(now));
    const t = weeklyTitle(w);
    const row = board.week?.rows.find((r) => r.id === online.id);
    const rows = board.week?.rows ?? [];
    const status = row
      ? `You P${row.finish}, ${crewPlace(board, online.id).split(' of ')[0]}`
      : rows[0]
        ? `${rows[0].name.split(' ')[0]} leads, P${rows[0].finish}`
        : weekLeft(w.week, now);
    return { race: t.track, status };
  }
  /** Your best this week: this device's, or the server's if it has a better one (another device). */
  function bestKnown(week: number): WeekBest | null {
    const local = online.week && online.week.week === week ? online.week : null;
    for (const b of online.boards) {
      const r = b.week?.index === week ? b.week.rows.find((x) => x.id === online.id) : undefined;
      if (r && (!local || beats(r, local)))
        return {
          week,
          finish: r.finish,
          field: r.field,
          bestLap: r.bestLap,
          tries: Math.max(r.tries, local?.tries ?? 0),
          posted: true,
        };
    }
    return local;
  }
  /** This week's race, in words, for the Weekly race screen. */
  function weekView(): WeekView {
    const now = Date.now();
    const w = weeklyRace(weekIndex(now));
    const t = weeklyTitle(w);
    const slot = weeklyGrid(w).indexOf(0) + 1;
    return {
      track: t.track,
      series: t.series,
      terms: t.terms,
      car: `You drive the #${w.driver.number} of ${w.driver.first} ${w.driver.last}, from P${slot}.`,
      left: weekLeft(w.week, now),
      mine: myWeekLine(bestKnown(w.week), w.week),
    };
  }
  function keepOnline(next: Online) {
    online = next;
    saveOnline(store, online);
  }
  /** Fetch the boards in the background; redraw what's showing when they land. */
  function refreshBoards() {
    if (online.crews.length === 0 || !online.registered) return;
    // A weekly result that didn't reach the server yet goes first; it returns the boards too.
    const w = online.week;
    if (w && !w.posted && weekOpen(w.week, Date.now())) {
      sendWeek();
      return;
    }
    fetchBoards(online)
      .then((o) => {
        onlineDown = false;
        keepOnline(o);
        if (!startCard.hidden) startView.render(career, startSide());
        if (!crewCard.hidden) crewView.update(crewState());
      })
      .catch(() => {
        onlineDown = true;
        if (!startCard.hidden) startView.render(career, startSide());
      });
  }
  /** Send the weekly best; when it lands, redraw and tell the results screen where you stand. */
  function sendWeek() {
    const sent = online.week;
    postWeek(online)
      .then((o) => {
        onlineDown = false;
        // Another run may have finished meanwhile: keep it, and send it next time.
        keepOnline({ ...o, week: online.week === sent ? o.week : online.week });
        const place = online.boards.map((b) => crewPlace(b, online.id)).find(Boolean);
        const line = results.querySelector('.week-place');
        if (line && place) line.textContent = `You’re ${place} this week.`;
        if (!startCard.hidden) startView.render(career, startSide());
        if (!crewCard.hidden) crewView.update(crewState());
      })
      .catch(() => {
        onlineDown = true;
      });
  }
  function crewState(): CrewState {
    return {
      name: boardName(),
      myId: online.id,
      boards: online.boards,
      busy: crewBusy,
      message: crewMessage,
      note: boardAge(online.fetchedAt, Date.now(), onlineDown),
      week: weekView(),
    };
  }
  function crewError(e: unknown): string {
    const status = e instanceof OnlineError ? e.status : 0;
    if (status === 0) return 'No connection. Try again when you’re online.';
    if (status === 404) return 'No crew has that code. Check it with your friend.';
    if (status === 409) return 'That’s too many crews, or the crew is full.';
    if (status === 503) return 'The boards aren’t switched on yet.';
    return 'Something went wrong. Try again.';
  }
  /** Run a crew call: busy while it runs, then the message and a redraw. */
  function crewCall(run: (o: Online) => Promise<Online>, done: (o: Online) => string) {
    crewBusy = true;
    crewMessage = '';
    crewView.update(crewState());
    const me = { ...online, name: boardName() || 'Driver', face: boardFace() };
    run(me)
      .then((o) => {
        onlineDown = false;
        keepOnline(o);
        crewMessage = done(o);
      })
      .catch((e: unknown) => {
        crewMessage = crewError(e);
      })
      .finally(() => {
        crewBusy = false;
        if (!crewCard.hidden) crewView.update(crewState());
      });
  }
  const crewView = createCrewView(crewCard, {
    back: showStart,
    boards: () => openCrew('boards'),
    crew: () => openCrew('crew'),
    week: () => openCrew('week'),
    race: raceWeekly,
    setName(name) {
      const clean = cleanText(name, 30);
      if (!clean) return;
      keepOnline({ ...online, name: clean });
      if (!online.registered) {
        crewMessage = `Saved. You’re ${clean} on the boards.`;
        crewView.update(crewState());
        return;
      }
      crewCall(hello, () => `Saved. You’re ${clean} on the boards.`);
    },
    join(code) {
      const c = normalCode(code);
      if (c.length !== 6) {
        crewMessage = 'A crew code is 6 letters and numbers.';
        crewView.update(crewState());
        return;
      }
      crewCall(
        (o) => joinCrew(o, c),
        (o) => `You’re in ${o.boards.find((b) => b.code === c)?.name ?? 'the crew'}.`,
      );
    },
    create(name) {
      const n = cleanText(name, 20) || `${boardName().split(' ')[0] || 'My'}’s crew`;
      crewCall(
        (o) => createCrew(o, n),
        (o) => `Started ${n}. Send friends the code ${o.crews[o.crews.length - 1] ?? ''}.`,
      );
    },
    leave(code) {
      crewCall(
        (o) => leaveCrew(o, code),
        () => 'You left the crew.',
      );
    },
  });
  /** Run this week's crew race. */
  function raceWeekly() {
    weekly = weeklyRace(weekIndex(Date.now()));
    crewCard.hidden = true;
    startCard.hidden = true;
    plan = weeklyPlan(weekly);
    fresh = true;
    start();
  }
  function openCrew(mode: CrewMode) {
    startCard.hidden = true;
    menu.hidden = true;
    homeCard.hidden = true;
    hubCard.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    crewMessage = '';
    crewView.open(mode, crewState());
    crewCard.hidden = false;
    overlay.hidden = false;
    refreshBoards();
  }

  /** After a race: send Skill and laps; a crew record replaces the banner if results still show. */
  function syncAfterRace(skill: SkillProfile) {
    if (!online.registered || online.crews.length === 0) return;
    syncSkill(online, skill)
      .then((records) => {
        onlineDown = false;
        const b = crewRecordBanner(records);
        if (b && !results.hidden) {
          const words = results.querySelector('.result-head > div');
          const old = words?.querySelector('.record-banner');
          const fresh = recordBanner(b)[0];
          if (fresh && old) old.replaceWith(fresh);
          else if (fresh) words?.querySelector('h2')?.after(fresh);
        }
        refreshBoards();
      })
      .catch(() => {
        onlineDown = true;
      });
  }

  function showStart() {
    menu.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    hubCard.hidden = true;
    newCareerCard.hidden = true;
    interviewCard.hidden = true;
    homeCard.hidden = true;
    crewCard.hidden = true;
    applyCar();
    startView.render(career, startSide());
    startCard.hidden = false;
    overlay.hidden = false;
    startView.focus();
    refreshBoards();
  }
  function showHome() {
    // An unanswered interview (the app closed after the results) comes first.
    if (openInterview()) return;
    startCard.hidden = true;
    crewCard.hidden = true;
    menu.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    hubCard.hidden = true;
    newCareerCard.hidden = true;
    interviewCard.hidden = true;
    homeCard.hidden = false;
    overlay.hidden = false;
    renderHome();
  }

  /** The sponsor paints the player's car: the signed one, or the house sponsor before a career. */
  function applyCar() {
    if (career) setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    else setActiveRoster(DRIVERS);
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
    startCard.hidden = true;
    crewCard.hidden = true;
    menu.hidden = true;
    homeCard.hidden = true;
    newCareerCard.hidden = true;
    interviewCard.hidden = true;
    results.hidden = true;
    settingsCard.hidden = true;
    // The hub shows numbers and names from the career's series.
    if (career) setActiveRoster(seriesOf(career).drivers, seriesOf(career).carClass.id);
    renderHub();
    hubCard.hidden = false;
    overlay.hidden = false;
  }

  /** Results of a career race: the finish, points, money, and what changed. */
  /** Fold the race into the Skill profile (every race counts) and save it. */
  function rateSkill(r: RaceResult, inCareer: boolean): SkillChange {
    const seriesId =
      inCareer && career
        ? career.seriesId
        : weekly
          ? weekly.series.id
          : quickSeries(settings.quickSeries).id;
    const today = new Date().toISOString().slice(0, 10);
    const change = addRace(loadSkill(store), r, inCareer ? 'career' : 'quick', seriesId, today);
    saveSkill(store, change.profile);
    syncAfterRace(change.profile);
    return change;
  }

  /** The yellow record banner under the finish line, or nothing. */
  function recordBanner(b: RecordBanner | null): HTMLElement[] {
    if (!b) return [];
    const box = document.createElement('div');
    box.className = 'record-banner';
    const cup = document.createElement('span');
    cup.className = 'record-cup';
    cup.setAttribute('aria-hidden', 'true');
    const words = document.createElement('div');
    const title = document.createElement('b');
    title.className = 'px';
    title.textContent = b.title;
    const line = document.createElement('small');
    line.textContent = b.line;
    words.append(title, line);
    const time = document.createElement('span');
    time.className = 'record-time px';
    time.textContent = b.time;
    box.append(cup, words, time);
    return [box];
  }

  function careerResults(
    race: RaceResult,
    r: RaceReport,
    skill: SkillChange,
    banner: RecordBanner | null,
  ) {
    const pos = race.position;
    const out = race.out;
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
    const moved = [...r.up, ...r.down];
    if (moved.length > 0)
      notes.push(
        `Ratings: ${moved
          .map((k) => {
            const d = r.moves[k] ?? 0;
            return `${RATING_LABELS[k]} ${d > 0 ? '+' : '−'}${Math.abs(d)}`;
          })
          .join(', ')}.`,
      );
    const streak = streakNote(r.streak, r.streakFans);
    notes.push(
      `${r.fans >= 0 ? '+' : ''}${r.fans.toLocaleString('en-US')} fans${streak ? ` (${streak})` : ''}.`,
    );
    const sk = skillNote(skill);
    if (sk) notes.push(sk);
    if (career) notes.push(`Bank: ${money(career.money)}.`);
    if (r.balance) notes.push(balanceNote(r.balance));
    if (r.newRivals.length > 0)
      notes.push(
        `New ${r.newRivals.length === 1 ? 'rival' : 'rivals'}: ${r.newRivals.map((n) => `#${n}`).join(', ')}.`,
      );
    results.innerHTML = '';
    // A win gets its moment: the card goes gold under a checkered band.
    results.classList.toggle('won', pos === 1 && !out);
    const big = document.createElement('p');
    big.className = 'big px';
    big.textContent = `P${pos}`;
    const h = document.createElement('h2');
    h.className = 'px';
    h.textContent = out
      ? 'Too much damage. Your race is over.'
      : finishLine(pos, race.config.playerSlot + 1, race.order.length);
    const p = document.createElement('p');
    p.textContent = notes.join(' ');
    const head = document.createElement('div');
    head.className = 'result-head';
    const words = document.createElement('div');
    words.append(h, ...recordBanner(banner), p);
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
    // A big moment: the reporter is waiting.
    go.textContent = career?.interview ? 'Interview' : 'Continue';
    go.onclick = () => {
      plan = newRace();
      hub.setTab('race');
      if (!openInterview()) showHome();
    };
    results.append(head, stats, go);
    menu.hidden = true;
    results.hidden = false;
    overlay.hidden = false;
    go.focus({ preventScroll: true });
  }

  function setDifficulty(d: Difficulty) {
    difficulty = d;
    settings.difficulty = d;
    saveSettings(store, settings);
    document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.difficulty === d));
    });
    if (!chase.open) {
      plan = newRace();
      menuText();
    }
  }

  // The race pauses when the app leaves the foreground.
  onBackground(() => chase.pause());
  // Browsers only start sound after a tap or key press.
  window.addEventListener('pointerdown', () => audio.unlock());
  window.addEventListener('keydown', () => audio.unlock());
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
  /** The quick race screen: series, driver, length, field, difficulty and track. */
  const quickView = createQuickView(menu, {
    series(dir) {
      setQuickSeries(stepSeries(settings.quickSeries, dir).id);
    },
    driver(dir) {
      const series = quickSeries(settings.quickSeries);
      setQuickDriver(stepDriver(series, settings.quickDriver, dir).number);
    },
    pickDriver: setQuickDriver,
    track(dir) {
      setTrack(stepTrack(track.id, dir));
    },
    length(dir) {
      setRaceLength(cycle(LENGTHS, raceLength, dir));
    },
    field(dir) {
      setFieldSize(cycle(FIELD_SIZES, fieldSize, dir));
    },
    difficulty(dir) {
      setDifficulty(cycle(DIFFICULTIES, difficulty, dir));
    },
    setup(dir) {
      if (!setupMatters(track)) return;
      settings.quickSetup = stepSetup(settings.quickSetup, dir);
      saveSettings(store, settings);
      remake();
    },
    back: showStart,
  });
  function menuText() {
    const series = quickSeries(settings.quickSeries);
    quickView.render({
      series,
      driver: quickDriver(series, settings.quickDriver),
      track,
      length: raceLength,
      field: fieldSize,
      difficulty,
      setup: settings.quickSetup,
      setupOk: setupMatters(track),
      laps: lapsFor(classTrack(track, series.carClass), raceLength),
      start: plan.playerSlot + 1,
      learn: !settings.tutorialDone,
    });
  }
  /** Puts you in the picked driver's car, with the rest of their series around you. */
  function applyQuickCar() {
    const series = quickSeries(settings.quickSeries);
    const me = quickDriver(series, settings.quickDriver);
    setActiveRoster(
      series.drivers.filter((d) => d !== me),
      series.carClass.id,
    );
    setPlayerCar(me.sponsor, me.number);
  }
  /** A new grid for the menu after any pick changes. */
  function remake() {
    if (!chase.open) plan = newRace();
    menuText();
  }
  function setQuickSeries(id: string) {
    settings.quickSeries = quickSeries(id).id;
    // Keep the number if the new series has it, else its first driver.
    settings.quickDriver = quickDriver(quickSeries(id), settings.quickDriver).number;
    saveSettings(store, settings);
    remake();
  }
  function setQuickDriver(num: string) {
    settings.quickDriver = num;
    saveSettings(store, settings);
    remake();
  }
  function setTrack(t: Track) {
    track = t;
    settings.trackId = t.id;
    saveSettings(store, settings);
    remake();
  }
  function setRaceLength(l: RaceLength) {
    raceLength = l;
    settings.raceLength = l;
    saveSettings(store, settings);
    remake();
  }
  function setFieldSize(n: FieldSize) {
    fieldSize = n;
    settings.fieldSize = n;
    saveSettings(store, settings);
    remake();
  }

  // Settings: saved on change, applied to the page and the sound.
  function applySettings() {
    const root = el('game');
    root.classList.toggle('calm', settings.reducedMotion);
    root.classList.toggle('large-text', settings.largeText);
    audio.setSound(settings.sound);
    audio.setHaptics(settings.haptics);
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
        reducedMotion: settings.reducedMotion,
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
      lessons = true;
      fresh = false;
      start();
    },
  });
  function openSettings(from: 'home' | 'start' = 'home') {
    settingsFrom = from;
    startCard.hidden = true;
    crewCard.hidden = true;
    menu.hidden = true;
    homeCard.hidden = true;
    hubCard.hidden = true;
    results.hidden = true;
    newCareerCard.hidden = true;
    interviewCard.hidden = true;
    overlay.hidden = false;
    settingsCard.hidden = false;
    settingsView.open(settingsState());
  }
  applySettings();
  setDifficulty(difficulty);
  setFieldSize(fieldSize);
  setTrack(track);
  setRaceLength(raceLength);
  showStart();
  el('btn-go').addEventListener('click', () => {
    // The first time, the main button runs Learn to drive.
    if (!settings.tutorialDone) lessons = true;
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
          crewCard.hidden = true;
          quickView.reset();
          remake();
          menu.hidden = false;
        },
        hub(tab: HubTab) {
          showHome();
          homeCard.hidden = true;
          hub.setTab(tab);
          openHub();
        },
        /** The chase-view race running now, or null. */
        chaseRace: () => chase.race,
        /** Ends the race in the place given (the starting spot by default), for layout checks. */
        finishNow(pos?: number, out = false) {
          if (chase.open) chase.close();
          finish(resultAt(plan, pos ?? plan.playerSlot + 1, { playerNum: PLAYER.number, out }));
        },
        /** A post-race interview for a made-up race (`over` changes the race), for layout checks. */
        interview(over: Partial<InterviewContext> = {}, seed = 1) {
          if (!career) return;
          const iv = interviewFor(
            {
              position: 1,
              start: 12,
              out: false,
              wrecked: [],
              newRivals: [],
              beatRivals: [],
              streak: 1,
              track: 'Sunflower Speedway',
              ...over,
            },
            seed,
          );
          career = { ...career, interview: iv };
          openInterview();
        },
        /** A pre-race question for a big weekend, for layout checks. */
        preInterview(weekend: BigWeekend = 'finale', points?: PointsNote, seed = 1) {
          if (!career) return;
          const iv = preRaceInterview(
            {
              weekend,
              track: 'Sunflower Speedway',
              year: career.year,
              ...(points ? { points } : {}),
            },
            seed,
          );
          career = { ...career, interview: iv };
          openInterview();
        },
        /** Home with an interview headline on the strip (a rival's comeback with `rival`). */
        news(quote = 'I could have won that one with my eyes closed.', rival?: string) {
          if (!career) return;
          career = {
            ...career,
            news: {
              quote,
              track: 'Sunflower Speedway',
              pre: false,
              ...(rival
                ? { rival: { num: rival, text: 'Tell them I said hi. From behind them, soon.' } }
                : {}),
            },
          };
          showHome();
        },
        crew: (mode: CrewMode = 'week') => {
          showStart();
          openCrew(mode);
        },
        weekly: raceWeekly,
        /** The race about to run (or last run): its grid, track and field. */
        plan: () => plan,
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
  // The screen stays on while a race is running, and may sleep in the menus.
  function frame() {
    keepAwake(chase.open);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
