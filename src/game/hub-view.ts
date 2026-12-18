/**
 * The career screens home's tiles open: the next race (or the season wrap-up),
 * standings, schedule, garage, front office (shops and staff), staff hires, deals and record. Each is a full screen with a Home button
 * top left and no tab strip: home is where you pick a screen. Builds plain DOM
 * from the pure views in `src/ui/hub.ts`; every change goes back to the game
 * through `HubActions`, which owns the career.
 */
import { CAREER, type Career } from '../career/career';
import { chiefLook, CREW_CHIEF, type CrewChief } from '../career/crew-chief';
import { FACE } from '../render/palette';
import type { FacilityKey } from '../career/facilities';
import { champion, seasonOver, seasonRank, standings } from '../career/season';
import {
  GOAL_LEVELS,
  GOAL_NAMES,
  goalSpot,
  raceGoals,
  sponsorLook,
  type GoalLevel,
  type SponsorDeal,
} from '../career/sponsor';
import { money } from '../data/purse';
import { backButton, screenFoot, screenTop } from './screen-frame';
import { RACE_LENGTH_NAMES, type RaceLength } from '../data/race-length';
import { activeBody, carNumber, PLAYER, type Sponsor } from '../data/roster';
import { drawPreview, sponsorLivery } from '../render/cars';
import { color } from '../ui/tokens';
import { logoBadge, nameInk } from './logo-view';
import { faceArt } from './face-view';
import { fullName } from '../career/identity';
import { overall, overallRating } from '../career/driver';

/** The car in a sponsor's paint, seen from behind and a little to the side. */
function carArt(sponsor: Sponsor, w: number, ht: number, num: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const r = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  c.width = Math.round(w * r);
  c.height = Math.round(ht * r);
  c.style.width = `${w}px`;
  c.style.height = `${ht}px`;
  c.className = 'car-art';
  c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d');
  if (g) {
    g.scale(r, r);
    drawPreview(g, w, ht, sponsorLivery(sponsor), num, 40, activeBody());
  }
  return c;
}
import type { Difficulty } from '../sim';
import {
  chiefPrice,
  chiefSpecialty,
  chiefMarket,
  staffLine,
  dealLine,
  driverFacts,
  HUB_TABS,
  nameOf,
  nextRaceView,
  nextSetup,
  offSeason,
  chaseLine,
  ratingRows,
  shopLine,
  shopRows,
  sponsorMarket,
  sponsorSize,
  pickedSeason,
  standingsRows,
  type StandingsPick,
  standingsSummary,
  type HubTab,
  theRace,
} from '../ui/hub';
import { recordTiles, seasonLines, trophies } from '../career/trophies';

/** Trophies on one page of the Record (two rows of three). */
const TROPHIES_PER_PAGE = 6;
/** Season lines on one page of the Record. */
const SEASONS_PER_PAGE = 5;
import {
  defaultRound,
  pageOf,
  raceDetail,
  seriesChoices,
  seriesFor,
  seriesShort,
  topRows,
  weekRows,
  WEEKS_PER_PAGE,
} from '../ui/schedule';
import { teamSeat, type TeamRow } from '../career/contracts';
import {
  careerBoard,
  careerSeries,
  careerVerdict,
  chiefOf,
  ownerOf,
  playerTeam,
  seriesOf,
  setupNumberView,
  type RaceSetup,
  type SetupNumberView,
} from '../career/career';
import { shopAverage, type Series } from '../data/tour';
import { barPct, crewCall, GUESS_STEPS, lastLine, narrowRows, stepGuess } from '../ui/setup-number';
import { setupMatters } from '../sim';
import { TEAM_STRENGTH_SPEED, teamStrength } from '../data/team-strengths';
import {
  chiefSetupLine,
  grooveWord,
  laneBars,
  packLine,
  setupAdvice,
  setupLabel,
  SETUP_STEPS,
  specialtyLine,
  teamLine,
} from '../ui/setup';
import { onLastChance, ownerBox, ownerLine } from '../career/owner';
import { driverIn, LADDER } from '../data/ladder';
import { sillySeason, type Move } from '../career/silly-season';
import { KIND_ORDER, moveNews, nextSeasonLine, numberNow, touches } from '../career/silly-news';
import { seasonFor } from '../career/schedule';
import { driverBio, driverProfile, knackLine, withYouLine } from '../career/profile';
import { driversToWatch, storylines } from '../career/storylines';
import { makeBadge } from '../ui/make-badge';
import { MAKES } from '../data/makes';
import {
  boardGroups,
  dealLine as teamDealLine,
  firstPick,
  lineupRows,
  shortName,
  offersLine,
  ordinal,
  rowKey,
  rowTag,
  shopLevel,
  signLabel,
  signWord,
  TEAMS_PER_PAGE,
  teamRecord,
  tierLine,
} from '../ui/teams';

export interface HubActions {
  race(): void;
  back(): void;
  newCareer(): void;
  upgrade(key: FacilityKey): void;
  /** Step the car number up or down. */
  sign(deal: SponsorDeal): void;
  /** Pick Easy, Regular or Hard for the sponsor goal. */
  pickGoal(level: GoalLevel): void;
  /** Pick the car setup, -2 (More low) to 2 (More high). */
  pickSetup(step: number): void;
  /** Pick the setup number (Legend careers). */
  pickSetupNumber(value: number): void;
  /** Sign a sponsor on the Pick your sponsor screen (the step after the team). */
  pickSponsor(deal: SponsorDeal): void;
  hire(chief: CrewChief): void;
  /** Pay for a fresh list of crew chiefs. */
  refreshHires(): void;
  /** Start next season: stay put (null), re-sign, or sign with a team from `careerOffers`. */
  /** Close the season, signing `pick` (null stays put) with car `number` (one of the team's). */
  nextSeason(pick: TeamRow | null): void;
  /** Open another career screen. */
  open(tab: HubTab): void;
}

type Kids = (Node | string | null | false)[];

function h(tag: string, cls: string, ...kids: Kids): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

function button(cls: string, text: string, onClick: () => void, disabled = false): HTMLElement {
  const b = h('button', cls, text) as HTMLButtonElement;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

/** A sponsor card's top: its logo coin and name on the sponsor's color. */
function sponsorBand(sp: Sponsor): HTMLElement {
  const band = h(
    'div',
    'band',
    logoBadge(sp, 30, { round: true, invert: true }),
    h('b', 'px', sp.name),
  );
  band.style.background = sp.primary;
  band.style.color = nameInk(sp, color.ink, color.inkOnAccent);
  return band;
}

/** A titled panel on a career screen. */
function panel(title: string, ...kids: Kids): HTMLElement {
  return h('section', 'hub-panel', h('h3', 'eyebrow', title), ...kids);
}

/** Marks a panel so the career tour can point at it. */
function tagged(name: string, el: HTMLElement): HTMLElement {
  el.dataset.panel = name;
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
/** A five-point star in a 24 × 24 box. */
const STAR_POINTS =
  '12,1.5 15.1,8.3 22.5,9.1 17,14.1 18.5,21.5 12,17.8 5.5,21.5 7,14.1 1.5,9.1 8.9,8.3';

function starIcon(cls: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  const p = document.createElementNS(SVG, 'polygon');
  p.setAttribute('points', STAR_POINTS);
  svg.append(p);
  return svg;
}

/**
 * Star ratings drawn as stars, Retro Bowl style: five stars filled in half
 * steps, and a crew chief's boost as outlined stars past the filled ones.
 */
export function starRow(value: number, boosted = value): HTMLElement {
  const row = h('span', 'stars');
  row.setAttribute('role', 'img');
  row.setAttribute(
    'aria-label',
    boosted > value ? `${value} stars, ${boosted} with the crew chief` : `${value} stars`,
  );
  for (let k = 0; k < 5; k++) {
    const fill = Math.min(1, Math.max(0, value - k));
    const boost = Math.min(1, Math.max(0, boosted - k));
    const star = h('span', 'star');
    star.append(starIcon('base'));
    if (boost > fill) {
      const b = h('span', 'part boost');
      b.style.width = `${boost * 100}%`;
      b.append(starIcon(''));
      star.append(b);
    }
    if (fill > 0) {
      const f = h('span', 'part on');
      f.style.width = `${fill * 100}%`;
      f.append(starIcon(''));
      star.append(f);
    }
    row.append(star);
  }
  return row;
}

/**
 * A page stepper for the bottom row: back, what's shown, forward. Standings
 * steps through races with it, Schedule and the team board through pages.
 */
function pager(
  label: string,
  back: () => void,
  forward: () => void,
  canBack: boolean,
  canForward: boolean,
  names = { back: 'Earlier', forward: 'Later' },
): HTMLElement {
  const prev = button('ghost step px', '', back, !canBack);
  prev.append(h('i', 'chev'));
  prev.setAttribute('aria-label', names.back);
  const next = button('ghost step px nc-next', '', forward, !canForward);
  next.append(h('i', 'chev'));
  next.setAttribute('aria-label', names.forward);
  const wrap = h('div', 'foot-week', prev, h('span', 'px', label), next);
  wrap.setAttribute('aria-live', 'polite');
  return wrap;
}

const DIFFICULTY_WORDS: Record<Difficulty, string> = {
  rookie: 'Rookie',
  pro: 'Pro',
  legend: 'Legend',
};

export function createHubView(card: HTMLElement, actions: HubActions) {
  let tab: HubTab = 'race';
  /** A line about what just happened (the off-season), shown once on the race tab. */
  let notice = '';

  function startView(difficulty: Difficulty, length: RaceLength): Node[] {
    return [
      h('h2', 'px', 'Start a career'),
      h(
        'p',
        '',
        `You start in the Regional Tour with a small team, ${money(CAREER.startMoney)} and a lot to learn. Difficulty is ${DIFFICULTY_WORDS[difficulty]} and races are ${RACE_LENGTH_NAMES[length]}; change them in Settings.`,
      ),
      h(
        'div',
        'row wide-first',
        button('go px', 'Start career', actions.newCareer),
        button('ghost px', 'Back', actions.back),
      ),
    ];
  }

  function raceTab(career: Career): Node[] {
    const series = seriesOf(career);
    const out: Node[] = [];
    if (notice) out.push(h('p', 'hub-notice', notice));
    if (seasonOver(series, career.season)) {
      if (overPage === 'moves') return [movesPage(career)];
      const me = seasonRank(series, career.season, PLAYER.number);
      const row = standings(career.season).find((s) => s.num === PLAYER.number);
      const champ = champion(series, career.season);
      out.push(
        h(
          'p',
          '',
          `You finished ${me}${me % 100 >= 11 && me % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][me % 10] ?? 'th')} of ${standings(career.season).length} with ${row?.points ?? 0} points and ${row?.wins ?? 0} ${row?.wins === 1 ? 'win' : 'wins'}. ${champ && champ.num !== PLAYER.number ? `${nameOf(champ.num, series)} is the champion.` : 'You are the champion.'}`,
        ),
      );
      out.push(ownerPara(career, true));
      if (series.tier < 5 || careerBoard(career).length > 0) {
        out.push(h('h3', 'px', 'Next season'), h('p', 'hub-line', offersLine(careerBoard(career))));
      }
      return out;
    }
    const setup = nextSetup(career);
    if (!setup) return out;
    if (racePage === 'drivers') {
      out.push(driversPage(career));
      return out;
    }
    const numbers = setupNumberView(career);
    if (racePage === 'setup' && numbers) {
      out.push(numberPage(career, setup, numbers));
      return out;
    }
    if (racePage === 'setup' && setupMatters(setup.track)) {
      out.push(setupPage(career, setup));
      return out;
    }
    const v = nextRaceView(career, setup);
    const fact = (label: string, value: string) =>
      h('div', '', h('dt', '', label), h('dd', 'px', value));
    const chase = chaseLine(career);
    const lines: (HTMLElement | null)[] = [
      chase ? h('p', 'hub-line', chase) : null,
      ownerPara(career, false),
      // Pick the sponsor goal right here, so it isn't missed on the way to Race.
      goalPicker(career) ??
        h('p', 'hub-line', h('b', '', 'Sponsor goal: '), `${v.goal}. ${v.bonus}.`),
      v.tip ? h('p', 'hub-line', h('b', '', 'Crew chief: '), v.tip) : null,
      v.rivals ? h('p', 'hub-line warn', v.rivals) : null,
    ];
    out.push(
      h(
        'div',
        'hub-cols race-cols',
        panel(
          v.track,
          h('p', 'px team-name', v.name),
          h('dl', 'facts', ...v.facts.map((f) => fact(f.label, f.value))),
        ),
        panel('Your weekend', ...lines),
      ),
    );
    return out;
  }

  /** Next race: the weekend (goals, chief), the drivers (news and who to watch) or the car setup. */
  let racePage: 'weekend' | 'drivers' | 'setup' = 'weekend';

  /** Opens a driver's profile in your series; Back returns to `from`. */
  function showDriver(career: Career, num: string, from: HubTab) {
    profileNum = num;
    profileSeries = career.seriesId;
    profileFrom = from;
    actions.open('driver');
  }

  /** A row you can tap or press Enter on. */
  function tappable(el: HTMLElement, label: string, go: () => void): HTMLElement {
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', label);
    el.addEventListener('click', go);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        go();
      }
    });
    return el;
  }

  /** Next race's Drivers page: the week's headlines and three drivers to watch. */
  function driversPage(career: Career): HTMLElement {
    const series = seriesOf(career);
    const news = h('ul', 'news-list');
    for (const st of storylines(career)) {
      const li = h('li', '', h('b', '', st.title), h('span', '', st.text));
      if (st.num)
        tappable(li, `${st.title}, profile`, () => showDriver(career, st.num ?? '', 'race'));
      if (st.num) li.classList.add('tap');
      news.append(li);
    }
    const watch = h('ul', 'watch-list');
    for (const w of driversToWatch(career)) {
      const d = driverIn(series, w.num);
      if (!d) continue;
      const bio = driverBio(series, d);
      const plate = h('b', 'prof-plate px', carNumber(w.num));
      plate.style.background = d.sponsor.primary;
      plate.style.color = nameInk(d.sponsor, color.ink, color.inkOnAccent);
      const li = h(
        'li',
        'tap',
        faceArt(bio.face, sponsorLivery(d.sponsor), 40, 'face-art watch-face'),
        h(
          'div',
          'watch-who',
          h('p', 'watch-name', plate, h('b', '', `${d.first} ${d.last}`)),
          h('p', 'watch-why', w.why),
        ),
      );
      watch.append(
        tappable(li, `${d.first} ${d.last}, profile`, () => showDriver(career, w.num, 'race')),
      );
    }
    return h(
      'div',
      'hub-cols race-cols drivers-cols',
      panel('Around the series', news),
      panel('Drivers to watch', watch),
    );
  }

  /** The season-complete screen's page: the season, or the silly season's moves. */
  let overPage: 'season' | 'moves' = 'season';
  /** The silly season page shown: an index into `movePages`. */
  let movesAt = 0;
  const MOVES_PER_PAGE = 8;

  /**
   * The silly season a page at a time: each series' moves (anyone leaving or
   * joining it), yours first, then up the ladder and back round.
   */
  function movePages(career: Career): { series: Series; moves: Move[]; k: number; of: number }[] {
    const all = sillySeason(career) ?? [];
    const at = Math.max(
      0,
      LADDER.findIndex((x) => x.id === career.seriesId),
    );
    const order = [...LADDER.slice(at), ...LADDER.slice(0, at)];
    return order.flatMap((series) => {
      const moves = all
        .filter((m) => touches(m, series.id))
        .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
      const of = Math.max(1, Math.ceil(moves.length / MOVES_PER_PAGE));
      return Array.from({ length: of }, (_, k) => ({
        series,
        moves: moves.slice(k * MOVES_PER_PAGE, (k + 1) * MOVES_PER_PAGE),
        k,
        of,
      }));
    });
  }

  /** The silly season: who's moving for next season, one series a page. */
  function movesPage(career: Career): HTMLElement {
    const pages = movePages(career);
    const page = pages[Math.min(movesAt, pages.length - 1)];
    const list = h('ul', 'news-list moves-list');
    for (const m of page?.moves ?? []) {
      const n = moveNews(m);
      const li = h('li', '', h('b', '', n.title), h('span', '', n.text));
      const num = numberNow(m, career.seriesId);
      if (num) {
        li.classList.add('tap');
        tappable(li, `${n.title}, profile`, () => showDriver(career, num, 'race'));
      }
      list.append(li);
    }
    return h(
      'section',
      'hub-panel moves-panel',
      h('h3', 'px', page ? `Silly season: ${page.series.name}` : 'Silly season'),
      page?.moves.length
        ? list
        : h('p', 'hub-line', 'Nobody is moving in this series. Every seat stays as it is.'),
    );
  }

  /** The season-complete screen's bottom row: Silly season (or Season), and the series' pages. */
  function overFoot(career: Career): HTMLElement[] {
    const moves = overPage === 'moves';
    const flip = button('ghost px', moves ? 'Season' : 'Silly season', () => {
      overPage = moves ? 'season' : 'moves';
      movesAt = 0;
      actions.open('race');
    });
    if (!moves) return [flip, h('span', 'foot-gap')];
    const pages = movePages(career);
    const at = Math.min(movesAt, pages.length - 1);
    const page = pages[at];
    const turn = (k: number) => () => {
      movesAt = Math.max(0, Math.min(pages.length - 1, k));
      actions.open('race');
    };
    const label = page
      ? `${seriesShort(page.series)}${page.of > 1 ? ` ${page.k + 1}/${page.of}` : ''}`
      : '';
    return [
      flip,
      pager(label, turn(at - 1), turn(at + 1), at > 0, at < pages.length - 1, {
        back: 'Earlier moves',
        forward: 'More moves',
      }),
    ];
  }

  /** Next race's bottom row: Weekend, Drivers and Setup (not on superspeedways). */
  function raceFoot(career: Career): HTMLElement | null {
    const setup = nextSetup(career);
    const numbers = setupNumberView(career);
    if (!setup) return null;
    const hasSetup = numbers !== null || setupMatters(setup.track);
    const seg = h('div', 'seg foot-pages');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Show');
    const pages: (readonly ['weekend' | 'drivers' | 'setup', string])[] = [
      ['weekend', 'Weekend'],
      ['drivers', 'Drivers'],
    ];
    if (hasSetup)
      pages.push([
        'setup',
        numbers ? `Setup: ${numbers.guess}` : `Setup: ${setupLabel(career.setupPick ?? 0)}`,
      ]);
    for (const [id, label] of pages) {
      const b = button('px', label, () => {
        racePage = id;
        actions.open('race');
      });
      b.setAttribute('aria-pressed', String(racePage === id));
      seg.append(b);
    }
    return seg;
  }

  /**
   * The setup number page (Legend careers, Nolan, Dec 14): the crew's range and
   * what narrows it on the left; the guess, its place on the series' numbers
   * and the last run here on the right.
   */
  function numberPage(career: Career, setup: RaceSetup, v: SetupNumberView): HTMLElement {
    const t = setup.track;
    const chief = chiefOf(career);
    const look = chiefLook(chief);
    const first = chief.name.split(' ')[0] ?? chief.name;
    const fact = (label: string, value: string) =>
      h('div', '', h('dt', '', label), h('dd', 'px', value));
    const chiefRow = h(
      'div',
      'setup-chief',
      faceArt(
        look.face,
        { primary: PLAYER.sponsor.primary, secondary: PLAYER.sponsor.secondary },
        40,
        'face-art',
        { chief: true, cap: look.cap, older: look.older },
      ),
      h('p', 'hub-line', crewCall(v, first)),
    );
    const rows = narrowRows({
      chiefStars: chief.stars,
      specialist: chief.specialty === t.kind,
      specialtyName: chiefSpecialty(chief),
      team: shopAverage(career.shop.facilities),
      driver: career.driver.ratings[t.kind],
    });
    const left = panel(
      t.name,
      chiefRow,
      h('dl', 'facts', ...rows.map((r) => fact(r.label, r.value))),
      h('p', 'hub-line', 'A better chief, their kind of track, shops and your rating narrow it.'),
    );
    // Tap or drag along the bar to set the number (the ±1 and ±10 steps still fine-tune it).
    const bar = h('div', 'num-bar');
    if (v.known === null) {
      bar.setAttribute('role', 'slider');
      bar.setAttribute('aria-label', 'Setup number');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', String(v.range));
      bar.setAttribute('aria-valuenow', String(v.guess));
      const at = (e: PointerEvent) => {
        const r = bar.getBoundingClientRect();
        const u = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
        return Math.round(u * v.range);
      };
      let dragging = false;
      bar.addEventListener('pointerdown', (e) => {
        dragging = true;
        bar.setPointerCapture(e.pointerId);
        mark.style.left = `${barPct(at(e), v.range)}%`;
        out.textContent = String(at(e));
      });
      bar.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        mark.style.left = `${barPct(at(e), v.range)}%`;
        out.textContent = String(at(e));
      });
      bar.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        actions.pickSetupNumber(at(e));
      });
    }
    const band = h('i', 'num-band');
    band.style.left = `${barPct(v.lo, v.range)}%`;
    band.style.width = `${Math.max(1, barPct(v.hi, v.range) - barPct(v.lo, v.range))}%`;
    const mark = h('b', 'num-mark');
    mark.style.left = `${barPct(v.guess, v.range)}%`;
    bar.append(band, mark);
    const scale = h('div', 'num-scale', h('span', '', '0'), h('span', '', String(v.range)));
    const out = h('output', 'num-value', String(v.guess));
    const pick = h('div', 'num-pick');
    pick.setAttribute('role', 'group');
    pick.setAttribute('aria-label', 'Setup number');
    const stepBtn = (by: number) => {
      const b = button('step px', by > 0 ? `+${by}` : `${by}`, () =>
        actions.pickSetupNumber(stepGuess(v, by)),
      );
      (b as HTMLButtonElement).disabled = v.known !== null;
      return b;
    };
    pick.append(
      stepBtn(GUESS_STEPS[0] ?? -10),
      stepBtn(GUESS_STEPS[1] ?? -1),
      out,
      stepBtn(GUESS_STEPS[2] ?? 1),
      stepBtn(GUESS_STEPS[3] ?? 10),
    );
    const right = panel(
      `Setup number: 0 to ${v.range}`,
      pick,
      bar,
      scale,
      h('p', 'hub-line', lastLine(v)),
      h(
        'p',
        'hub-line',
        `You start ${ordinal(setup.gridSpot)} of ${setup.config.fieldSize}. The closer to the number, the faster the car.`,
      ),
    );
    return h('div', 'hub-cols race-cols setup-cols', left, right);
  }

  /**
   * The car setup page (Nolan, Dec 9): the groove, your start, what the pack
   * runs and what your team and chief bring on the left; the five steps, turn
   * speed by lane and the chief's word on the right.
   */
  function setupPage(career: Career, setup: RaceSetup): HTMLElement {
    const t = setup.track;
    const chief = chiefOf(career);
    const step = career.setupPick ?? 0;
    const fact = (label: string, value: string) =>
      h('div', '', h('dt', '', label), h('dd', 'px', value));
    const team = playerTeam(career).name;
    const teamWords = teamLine(team, teamStrength(team, t.kind), t.kind, TEAM_STRENGTH_SPEED);
    const home = specialtyLine(chief.specialty, t.kind, CREW_CHIEF.specialtySpeed);
    const look = chiefLook(chief);
    const chiefRow = h(
      'div',
      'setup-chief',
      faceArt(
        look.face,
        { primary: PLAYER.sponsor.primary, secondary: PLAYER.sponsor.secondary },
        40,
        'face-art',
        {
          chief: true,
          cap: look.cap,
          older: look.older,
        },
      ),
      h(
        'span',
        '',
        h('b', 'px', chief.name),
        starRow(chief.stars),
        h('small', '', chiefSpecialty(chief)),
      ),
    );
    chiefRow.append(
      h(
        'p',
        'hub-line',
        home ? `${home} ${chiefSetupLine(chief.stars)}` : chiefSetupLine(chief.stars),
      ),
    );
    const left = panel(
      t.name,
      h(
        'dl',
        'facts',
        fact('Groove', grooveWord(t, career.difficulty)),
        fact('You start', `${ordinal(setup.gridSpot)} of ${setup.config.fieldSize}`),
      ),
      h('p', 'hub-line', packLine(t, career.difficulty)),
      teamWords ? h('p', 'hub-line', teamWords) : null,
      chiefRow,
    );
    const steps = h('div', 'setup-pick');
    steps.setAttribute('role', 'group');
    steps.setAttribute('aria-label', 'Car setup');
    for (const s of SETUP_STEPS) {
      const on = s.step === step;
      const b = button(on ? 'step on px' : 'step px', s.label, () => actions.pickSetup(s.step));
      b.setAttribute('aria-pressed', String(on));
      steps.append(b);
    }
    const bars = h('div', 'lane-bars');
    for (const b of laneBars(t, step, chief.stars, career.difficulty)) {
      const width = `${Math.min(100, (Math.abs(b.pct) / 4) * 100)}%`;
      const bar = h('i', b.pct < 0 ? 'down' : 'up');
      bar.style.width = width;
      bars.append(
        h(
          'div',
          'lane-bar',
          h('span', 'lane-name', b.lane),
          h('span', 'lane-neg', b.pct < 0 ? bar : null),
          h('span', 'lane-pos', b.pct > 0 ? bar : null),
          h('b', 'px', b.text),
          b.groove ? h('small', 'groove-tag', 'Groove') : h('small', '', ''),
        ),
      );
    }
    const first = chief.name.split(' ')[0] ?? chief.name;
    const right = panel(
      'Car setup: turn speed by lane',
      steps,
      bars,
      h(
        'p',
        'hub-line',
        setupAdvice(t, setup.gridSpot, setup.config.fieldSize, step, chief.stars, first),
      ),
    );
    return h('div', 'hub-cols race-cols setup-cols', left, right);
  }

  /** Watches the standings strip's size, to leave out notes that don't fit. */
  let stripFit: ResizeObserver | null = null;

  /** Standings: the series shown ('' is yours) and races counted (-1 is all run). */
  let standSeries = '';
  let standRound = -1;

  function standingsPick(career: Career): StandingsPick {
    const series = seriesFor(standSeries || career.seriesId, career);
    return standRound < 0 ? { series } : { series, round: standRound };
  }

  /** The driver whose profile is shown, and their series. */
  let profileNum = '';
  let profileSeries = '';
  /** Where a profile's Back goes: Standings, Next race or the team board. */
  let profileFrom: HubTab = 'standings';

  /** The drivers the profile steps through: the standings' order, without you. */
  function profileOrder(career: Career): string[] {
    return standingsRows(career, Infinity, standingsPick(career))
      .filter((r) => !r.me)
      .map((r) => r.num);
  }

  /** A driver's profile: who they are on the left, how they race and their season on the right. */
  function driverTab(career: Career): Node[] {
    if (!profileNum) profileNum = profileOrder(career)[0] ?? '';
    const series = seriesFor(profileSeries || career.seriesId, career);
    const p = driverProfile(career, profileNum, series);
    const d = driverIn(series, profileNum);
    if (!p || !d) return [panel('Driver', h('p', '', 'No driver to show.'))];
    const { bio, form } = p;
    const suit = sponsorLivery(d.sponsor);
    const plate = h(
      'b',
      'prof-plate px',
      series.id === career.seriesId ? carNumber(bio.num) : bio.num,
    );
    plate.style.background = d.sponsor.primary;
    plate.style.color = nameInk(d.sponsor, color.ink, color.inkOnAccent);
    const fact = (k: string, v: string) => h('div', '', h('dt', '', k), h('dd', '', v));
    const who = h(
      'section',
      'hub-panel prof-id',
      h(
        'div',
        'prof-head',
        faceArt(bio.face, suit, 88, 'face-art prof-face'),
        h(
          'div',
          'prof-name',
          h('p', 'prof-line', plate, h('span', 'prof-nick', `\u201c${bio.nickname}\u201d`)),
          h('h3', 'px', `${bio.first} ${bio.last}`),
          form.team
            ? h('p', 'team-tag', makeBadge(form.team.make, 12), h('span', '', form.team.name))
            : null,
          starRow(bio.rating),
        ),
      ),
      h(
        'dl',
        'prof-facts',
        fact('Age', String(bio.age)),
        fact('From', bio.hometown),
        fact('Seasons', String(bio.seasons)),
      ),
      h('h3', 'eyebrow', 'Off the track'),
      h('p', 'prof-fact', bio.facts[0] ?? ''),
    );
    const stat = (k: string, v: string) => h('div', '', h('dt', '', k), h('dd', 'px', v));
    const recent = h('ol', 'prof-recent');
    for (const f of form.recent) {
      recent.append(
        h('li', ['px', f === 1 ? 'win' : f <= 5 ? 'top' : ''].join(' ').trim(), String(f)),
      );
    }
    const you = [withYouLine(form), nextSeasonLine(career, series.id, profileNum)]
      .filter(Boolean)
      .join(' ');
    const how = h(
      'section',
      'hub-panel prof-form',
      h('h3', 'eyebrow', 'Scouting report'),
      h('p', 'prof-style', bio.style),
      h('p', 'prof-knack', knackLine(form)),
      h(
        'dl',
        'prof-stats',
        stat('Points', form.place === null ? '-' : ordinal(form.place)),
        stat('Wins', String(form.wins)),
        stat('Top 5s', String(form.top5)),
        stat('Best', form.best === null ? '-' : ordinal(form.best)),
      ),
      form.recent.length
        ? h('div', 'prof-last', h('span', 'eyebrow', 'Last races'), recent)
        : h('p', 'prof-knack', 'No races yet this season.'),
      you ? h('p', 'prof-you', you) : null,
    );
    return [h('div', 'hub-cols prof-cols', who, how)];
  }

  /** The bottom row on a profile: step to the driver ahead or behind in the points. */
  function driverFoot(career: Career): HTMLElement {
    const order = profileOrder(career);
    const i = order.indexOf(profileNum);
    const go = (k: number) => () => {
      const num = order[k];
      if (!num) return;
      profileNum = num;
      actions.open('driver');
    };
    return pager(
      i >= 0 ? `${i + 1} of ${order.length}` : '',
      go(i - 1),
      go(i + 1),
      i > 0,
      i >= 0 && i < order.length - 1,
      { back: 'Driver ahead', forward: 'Driver behind' },
    );
  }

  /** The bottom row on Standings: the four series, then back and forward a week. */
  function standingsFoot(career: Career): HTMLElement[] {
    const { series, season, run } = pickedSeason(career, standingsPick(career));
    const redraw = () => actions.open('standings');
    const pick = h('div', 'seg foot-series');
    pick.setAttribute('role', 'group');
    pick.setAttribute('aria-label', 'Series');
    for (const c of seriesChoices(career)) {
      const b = button('', c.label, () => {
        if (c.id === series.id) return;
        standSeries = c.id;
        standRound = -1;
        redraw();
      });
      b.classList.add('px');
      b.setAttribute('aria-pressed', String(c.id === series.id));
      if (c.mine) b.setAttribute('aria-label', `${c.label}, your series`);
      pick.append(b);
    }
    const shown = season.results.length;
    const step = (to: number) => () => {
      standRound = to >= run ? -1 : to;
      redraw();
    };
    const label = shown === 0 ? 'Before race 1' : `After race ${shown}`;
    const week = pager(label, step(shown - 1), step(shown + 1), shown > 0, shown < run, {
      back: 'A race earlier',
      forward: 'A race later',
    });
    return [pick, week];
  }

  /**
   * Standings, like Retro Bowl's league table: the four numbers as one short
   * strip, then the whole field in a box whose header stays put while the rows
   * scroll under your thumb, small markers on its edge showing there's more.
   */
  function standingsTab(career: Career): Node[] {
    const pick = standingsPick(career);
    const strip = h('dl', 'stand-strip');
    for (const t of standingsSummary(career, pick)) {
      // A one-line strip: a short note (a name, "of 11") stays, a sentence goes.
      const note = t.sub.replace(/ points$/, ' pts');
      const sub = note.length <= 12 ? h('small', '', note) : null;
      strip.append(h('div', '', h('dt', '', t.label), h('dd', 'px', t.value), sub));
    }
    const cols = ['Pos', 'Car', 'Driver', 'Rating', 'Pts', 'Behind', 'Wins', 'Top 5', 'Top 10'];
    const head = h('div', 'stand-row head', ...cols.map((c) => h('span', '', c)));
    const list = h('ol', 'stand-rows');
    for (const r of standingsRows(career, Infinity, pick)) {
      const n = (v: number) => (v > 0 ? String(v) : '-');
      const li = h(
        'li',
        ['stand-row', r.me ? 'me' : 'tap', r.cut ? 'cut' : '', r.pos === 1 ? 'lead' : '']
          .join(' ')
          .trim(),
        h('span', 'n px', r.pos === null ? '-' : String(r.pos)),
        h('span', 'num px', carNumber(r.num)),
        h(
          'span',
          'name',
          h('b', '', r.name),
          r.team
            ? h(
                'small',
                'team-tag',
                makeBadge(r.team.make, 12),
                h('span', '', shortName(r.team.name)),
              )
            : null,
        ),
        r.stars > 0 ? starRow(r.stars) : h('span', '', ''),
        h('span', 'pts px', String(r.points)),
        h(
          'span',
          'px',
          r.pos === null || r.behind === null ? '-' : r.behind === 0 ? 'Lead' : `-${r.behind}`,
        ),
        h('span', 'px', n(r.wins)),
        h('span', 'px', n(r.top5)),
        h('span', 'px', n(r.top10)),
      );
      // Tap a driver for their profile.
      if (!r.me) {
        li.tabIndex = 0;
        li.setAttribute('role', 'button');
        li.setAttribute('aria-label', `${r.name}, profile`);
        const show = () => {
          profileNum = r.num;
          profileSeries = pick.series?.id ?? career.seriesId;
          profileFrom = 'standings';
          actions.open('driver');
        };
        li.addEventListener('click', show);
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            show();
          }
        });
      }
      list.append(li);
    }
    // Small markers on the box's right edge, like Retro Bowl's: they only show
    // there's more to drag to above or below.
    const up = h('i', 'stand-more up');
    const down = h('i', 'stand-more down');
    const mark = () => {
      up.classList.toggle('on', list.scrollTop > 2);
      down.classList.toggle('on', list.scrollTop + list.clientHeight < list.scrollHeight - 2);
    };
    list.addEventListener('scroll', mark, { passive: true });
    const rail = h('div', 'stand-rail', up, down);
    rail.setAttribute('aria-hidden', 'true');
    requestAnimationFrame(() => requestAnimationFrame(mark));
    // A tile's short note (a name) that won't fit is left out, not cut off.
    // Measured once the screen is shown and has a size, again on a resize, and
    // when a label's face loads and widens it (so the labels are watched too).
    const fitNotes = () => {
      for (const note of strip.querySelectorAll<HTMLElement>('small')) {
        note.hidden = false;
        note.hidden = note.scrollWidth > note.clientWidth + 1;
      }
    };
    stripFit?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      stripFit = new ResizeObserver(fitNotes);
      stripFit.observe(strip);
      for (const label of strip.querySelectorAll('dt')) stripFit.observe(label);
    }
    const { mine, season } = pickedSeason(career, pick);
    const line = mine && standRound < 0 ? chaseLine(career) : null;
    const notes = line ? [h('p', 'hub-line', line)] : [];
    if (season.results.length === 0)
      notes.push(h('p', 'hub-line', 'No races run yet. Everyone starts on zero.'));
    return [
      strip,
      h('section', 'hub-panel stand-box', ...notes, h('div', 'stand-table', head, list), rail),
    ];
  }

  function garageTab(career: Career): Node[] {
    const ratings = h('ul', 'hub-list ratings');
    for (const r of ratingRows(career)) {
      const bar = h('span', 'progress', h('i', ''));
      const fill = bar.firstElementChild as HTMLElement;
      fill.style.width = `${Math.round(r.progress * 100)}%`;
      const num = h('span', 'rating-num px', String(r.rating));
      if (r.boosted > r.rating) {
        num.append(h('small', 'rating-boost', ` +${r.boosted - r.rating}`));
        num.setAttribute('aria-label', `${r.rating}, ${r.boosted} with the crew chief`);
      }
      ratings.append(h('li', '', h('b', '', r.label), num, bar));
    }
    const fact = (label: string, value: Node | string) =>
      h('div', '', h('dt', '', label), h('dd', 'px', value));
    const stars = overall(career.driver.ratings);
    const overallNum = h(
      'span',
      'overall-num',
      h('span', 'rating-num px', String(overallRating(career.driver.ratings))),
      starRow(stars),
    );
    return [
      h(
        'div',
        'hub-cols garage-cols',
        tagged(
          'car',
          panel(
            fullName(career.name),
            h(
              'div',
              'hub-driver',
              faceArt(career.face, PLAYER.sponsor, 52),
              h(
                'dl',
                'facts',
                fact('Overall', overallNum),
                ...driverFacts(career).map((f) => fact(f.label, f.value)),
              ),
            ),
            h(
              'div',
              'hub-car',
              carArt(PLAYER.sponsor, 84, 52, carNumber(PLAYER.number)),
              h(
                'dl',
                'facts',
                fact('Car', `#${carNumber(PLAYER.number)}`),
                fact('Team', shortName(career.contract.teamName)),
                fact('Paint', PLAYER.sponsor.name),
              ),
            ),
          ),
        ),
        tagged('driver', panel('Ratings', ratings)),
      ),
    ];
  }

  /** The three goals for the next race; the picked one in gold. */
  /** A sponsor's Sign button: just "Sign" ("Sign Big" read like the big deal). */
  function signButton(cls: string, d: SponsorDeal, go: () => void): HTMLElement {
    const b = button(cls, 'Sign', go);
    b.setAttribute('aria-label', `Sign ${d.sponsor.name}`);
    return b;
  }

  function goalPicker(career: Career): HTMLElement | null {
    const setup = nextSetup(career);
    if (!setup || !career.sponsor) return null;
    const row = h('div', 'goal-pick');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Sponsor goal');
    for (const lv of GOAL_LEVELS) {
      const g = setup.goals[lv];
      const on = career.goalPick === lv;
      const b = button(on ? 'goal on' : 'goal', '', () => actions.pickGoal(lv));
      b.replaceChildren(
        h('span', 'goal-level', GOAL_NAMES[lv]),
        h('b', 'px', goalSpot(g)),
        h('small', '', g.target === 1 ? 'the race' : 'or better'),
        h('span', 'goal-pay px', `+${money(g.bonus)}`),
      );
      b.setAttribute('aria-pressed', String(on));
      row.append(b);
    }
    return row;
  }

  /** Deals before a season's first race: this race's goal, or the sponsor offers. */
  let dealsPage: 'goal' | 'offers' = 'goal';

  /** Deals' bottom row before a season: the goal, or the offers. */
  function dealsFoot(career: Career): HTMLElement | null {
    if (!offSeason(career) || !career.sponsor) return null;
    const seg = h('div', 'seg foot-pages');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Show');
    for (const [id, label] of [
      ['goal', 'This race'],
      ['offers', 'Offers'],
    ] as const) {
      const b = button('px', label, () => {
        dealsPage = id;
        actions.open('deals');
      });
      b.setAttribute('aria-pressed', String(dealsPage === id));
      seg.append(b);
    }
    return seg;
  }

  function dealsTab(career: Career): Node[] {
    const open = offSeason(career);
    if (!career.sponsor) {
      return [
        panel(
          'Sponsor',
          h('p', 'hub-line', 'No sponsor yet.'),
          button('go px', 'Pick your sponsor', () => actions.open('sponsor')),
        ),
      ];
    }
    if (open && dealsPage === 'offers') {
      // The signed deal is one of the cards, marked, so it isn't shown twice.
      const offers = h('ul', 'offer-cards');
      for (const d of sponsorMarket(career)) {
        const current = d.sponsor.name === career.sponsor.sponsor.name;
        offers.append(
          offerCard(
            d,
            current
              ? h('span', 'tag px', 'Signed')
              : signButton('ghost px', d, () => actions.sign(d)),
            current,
          ),
        );
      }
      return [
        h(
          'p',
          'hub-line lead-line',
          'Sponsors sign before the first race of a season. A new one replaces your deal.',
        ),
        offers,
      ];
    }
    const deal = career.sponsor;
    const sp = sponsorLook(deal.sponsor);
    const setup = nextSetup(career);
    const picker = goalPicker(career);
    const fact = (label: string, value: string) =>
      h('div', '', h('dt', '', label), h('dd', 'px', value));
    const left = deal.seasons === 1 ? 'This season' : `${deal.seasons} seasons`;
    return [
      h(
        'div',
        'hub-cols deals-cols',
        panel(
          'Your sponsor',
          h('p', 'px deal-name', logoBadge(sp, 28), h('span', '', sp.name)),
          h(
            'div',
            'offer-mid',
            carArt(sp, 96, 58, carNumber(PLAYER.number)),
            h(
              'dl',
              'facts',
              fact('Size', sponsorSize(deal).replace(' sponsor', '')),
              fact('Deal', left),
            ),
          ),
          h(
            'p',
            'hub-line',
            open
              ? 'Want a different sponsor? See Offers before the first race.'
              : `Your deal runs through Year ${career.year + deal.seasons - 1}. New offers come before a season’s first race.`,
          ),
        ),
        setup && picker
          ? panel(
              'This race’s goal',
              h(
                'p',
                'hub-line',
                `You start ${ordinal(setup.gridSpot)} at ${theRace(setup.round.name)}. Pick a goal. It pays only if you make it.`,
              ),
              picker,
            )
          : panel('Goal', h('p', 'hub-line', `${dealLine(deal)}.`)),
      ),
    ];
  }

  /** A staff card: role band, portrait, name, stars and specialty, then a price or tag. */
  function staffCard(c: CrewChief, opts: { mine: boolean; foot: HTMLElement | null }): HTMLElement {
    const suit = opts.mine
      ? { primary: PLAYER.sponsor.primary, secondary: PLAYER.sponsor.secondary }
      : FACE.crew;
    const look = chiefLook(c);
    return h(
      'div',
      opts.mine ? 'staff-card mine' : 'staff-card',
      h('span', 'staff-role px', 'Crew chief'),
      faceArt(look.face, suit, 56, 'face-art staff-face', {
        chief: true,
        cap: look.cap,
        older: look.older,
      }),
      h('b', 'staff-name px', c.name),
      starRow(c.stars),
      h('small', '', chiefSpecialty(c)),
      opts.foot,
    );
  }

  /** The team owner's goal: where you stand, red when a miss would get you let go. */
  function ownerPara(career: Career, over: boolean): HTMLElement {
    const owner = ownerOf(career);
    const v = careerVerdict(career);
    const risky = over ? !v.met : onLastChance(owner) && v.position > owner.goal;
    return h(
      'p',
      risky ? 'hub-line warn' : 'hub-line',
      h('b', '', 'Owner goal: '),
      ownerLine(owner, v.position, over),
    );
  }

  /** The owner's goal on the Front office, next to the crew chief. */
  function ownerCard(career: Career): HTMLElement {
    const over = seasonOver(seriesOf(career), career.season);
    const box = ownerBox(ownerOf(career), careerVerdict(career).position, over);
    return h(
      'div',
      'owner-box',
      h('span', 'owner-label px', 'Owner goal'),
      h('b', 'owner-goal px', box.goal),
      h('small', '', box.status),
      box.warn ? h('small', 'owner-warn', box.warn) : null,
    );
  }

  function officeTab(career: Career): Node[] {
    const bars = h('ul', 'office-bars');
    for (const s of shopRows(career)) {
      const meter = h('span', 'segs');
      meter.setAttribute('role', 'img');
      meter.setAttribute('aria-label', `Level ${s.level} of 10`);
      for (let i = 1; i <= 10; i++) meter.append(h('i', i <= s.level ? 'on' : ''));
      // Two taps to buy: the first asks, so a stray tap doesn't spend the bank.
      const buy = s.max
        ? h('span', 'tag px', 'Top')
        : button(
            'ghost buy px',
            money(s.cost ?? 0),
            () => {
              if (!buy.classList.contains('armed')) {
                for (const b of bars.querySelectorAll('.buy.armed')) {
                  b.classList.remove('armed');
                  b.textContent = b.getAttribute('data-cost') ?? '';
                }
                buy.classList.add('armed');
                buy.textContent = 'Buy?';
                return;
              }
              actions.upgrade(s.key);
            },
            !s.canBuy,
          );
      if (!s.max) buy.setAttribute('data-cost', money(s.cost ?? 0));
      if (!s.max) buy.setAttribute('aria-label', `Upgrade ${s.name} for ${money(s.cost ?? 0)}`);
      bars.append(
        h(
          'li',
          '',
          h('div', 'what', h('b', 'px', s.name), h('small', '', s.max ? s.does : s.gain)),
          meter,
          h('b', 'lvl px', String(s.level)),
          buy,
        ),
      );
    }
    const chief = chiefOf(career);
    return [
      h(
        'div',
        'hub-cols office-cols',
        tagged(
          'shops',
          panel(
            career.team ? `${career.team} shops` : 'Shops',
            bars,
            h('p', 'hub-line', shopLine(career)),
          ),
        ),
        tagged(
          'staff',
          panel(
            'Staff',
            h(
              'div',
              'staff-one',
              staffCard(chief, { mine: true, foot: h('span', 'tag', chiefPrice(chief)) }),
              h('div', 'staff-side', ownerCard(career), h('p', 'hub-line', staffLine(chief))),
            ),
          ),
        ),
      ),
    ];
  }

  /** Staff hires' bottom-row button: a new list for a little Chase Cash. */
  function refreshButton(career: Career): HTMLElement {
    return button(
      'ghost px hub-go refresh',
      `Refresh hires ${money(CREW_CHIEF.refreshCost)}`,
      actions.refreshHires,
      career.money < CREW_CHIEF.refreshCost,
    );
  }

  function staffTab(career: Career): Node[] {
    const chief = chiefOf(career);
    const list = h('div', 'staff-list');
    for (const c of chiefMarket(career)) {
      const hired = c.id === chief.id;
      let foot: HTMLElement;
      if (hired) foot = h('span', 'tag px', 'Hired');
      else {
        foot = h(
          'button',
          'ghost buy hire px',
          h('b', '', money(c.salary)),
          h('small', '', 'paid now'),
        );
        foot.setAttribute(
          'aria-label',
          `Hire ${c.name} for ${money(c.salary)}, the season paid now`,
        );
        // The season's salary is paid on hiring (Nolan, Dec 18), so it has to be in the bank.
        if (career.money < c.salary) (foot as HTMLButtonElement).disabled = true;
        else foot.addEventListener('click', () => actions.hire(c));
      }
      list.append(staffCard(c, { mine: hired, foot }));
    }
    return [
      h(
        'div',
        'staff-cols',
        panel(
          'Current',
          staffCard(chief, { mine: true, foot: h('span', 'tag', chiefPrice(chief)) }),
        ),
        panel('Available', list),
      ),
    ];
  }

  /** Record: the list shown under the numbers, and its page. */
  let recordList: 'trophies' | 'seasons' = 'trophies';
  let recordPage = 0;
  /** Record's bottom row, drawn with the screen. */
  let recordFoot: HTMLElement[] = [];

  function recordTab(career: Career): Node[] {
    const tiles = h('dl', 'stats six');
    for (const t of recordTiles(career)) {
      tiles.append(h('div', '', h('dt', '', t.label), h('dd', 'px', t.value)));
    }
    const redraw = () => actions.open('record');
    const won = trophies(career);
    const seasons = seasonLines(career);
    const size = recordList === 'trophies' ? TROPHIES_PER_PAGE : SEASONS_PER_PAGE;
    const count = recordList === 'trophies' ? won.length : seasons.length;
    const pages = Math.max(1, Math.ceil(count / size));
    const page = Math.min(recordPage, pages - 1);
    const from = page * size;

    const seg = h('div', 'seg foot-pages');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Show');
    for (const [id, label] of [
      ['trophies', 'Trophies'],
      ['seasons', 'Seasons'],
    ] as const) {
      const b = button('px', label, () => {
        recordList = id;
        recordPage = 0;
        redraw();
      });
      b.setAttribute('aria-pressed', String(recordList === id));
      seg.append(b);
    }
    const turn = (to: number) => () => {
      recordPage = to;
      redraw();
    };
    recordFoot = [
      seg,
      pages > 1
        ? pager(
            `Page ${page + 1} of ${pages}`,
            turn(page - 1),
            turn(page + 1),
            page > 0,
            page < pages - 1,
          )
        : h('span', 'foot-gap'),
    ];

    let list: HTMLElement;
    if (recordList === 'trophies') {
      const shelf = h('ul', 'trophies');
      for (const t of won.slice(from, from + size)) {
        shelf.append(
          h(
            'li',
            t.kind,
            h('i', ''),
            h('div', 'what', h('b', '', t.title), h('small', '', t.detail)),
          ),
        );
      }
      list = panel(
        'Trophies',
        won.length > 0
          ? shelf
          : h(
              'p',
              'hub-line',
              'Nothing on the shelf yet. Win a race, a title, or move up a series.',
            ),
      );
    } else {
      list = panel(
        'Seasons',
        seasons.length > 0
          ? h(
              'ul',
              'hub-seasons',
              ...seasons.slice(from, from + size).map((line) => h('li', 'hub-line', line)),
            )
          : h('p', 'hub-line', 'Your first season is under way.'),
      );
    }
    return [tiles, list];
  }

  /** The team board picked row, by `rowKey`. */
  let picked = '';

  /** The picked team's facts: last season's points finish, wins and shop level. */
  function teamFacts(career: Career, row: TeamRow): HTMLElement {
    const series = careerSeries(career, row.seriesId);
    // Your own results count for your team (you race as the player's car, not a lineup number).
    const mine = row.seriesId === career.contract.seriesId && row.teamId === career.contract.teamId;
    const lineup = mine ? [...row.lineup, PLAYER.number] : row.lineup;
    const rec = series ? teamRecord(seasonFor(career, series), lineup) : null;
    const fact = (label: string, value: string, unit = '') =>
      h('div', '', h('dt', '', label), h('dd', 'px', value, unit ? h('small', '', unit) : null));
    return h(
      'dl',
      'facts team-facts',
      fact('Points', rec?.best ? ordinal(rec.best) : '-'),
      fact('Wins', String(rec?.wins ?? 0)),
      fact('Shop', String(shopLevel(row)), '/10'),
    );
  }

  /** The number you'd run on a team: yours if you're on it, else its open seat's. */
  function yourNumber(row: TeamRow): string {
    if (row.state === 'yours' || row.state === 'resign') return carNumber(PLAYER.number);
    return teamSeat(row.seriesId, row.teamId) ?? '';
  }

  /** The team's drivers, and your seat with them. */
  function teamLineup(career: Career, row: TeamRow): HTMLElement {
    const series = careerSeries(career, row.seriesId);
    const list = h('ul', 'team-lineup');
    const mine = yourNumber(row);
    const joining = row.state !== 'yours' && row.state !== 'resign';
    for (const d of series ? lineupRows(series, row.lineup) : []) {
      const drv = series?.drivers.find((x) => x.number === d.num);
      // Your own team's lineup shows a teammate on the seat number if you
      // run theirs (careers from before numbers were assigned).
      const shown = !joining && row.seriesId === career.seriesId ? carNumber(d.num) : d.num;
      const plate = h('span', 'plate px', shown);
      if (drv) {
        plate.style.background = drv.sponsor.primary;
        plate.style.color = nameInk(drv.sponsor, color.ink, color.inkOnAccent);
      }
      const li = h(
        'li',
        'tap',
        plate,
        h('b', '', d.name),
        h('span', 'stars-num px', `${d.stars}★`),
      );
      list.append(
        tappable(li, `${d.name}, profile`, () => {
          profileNum = d.num;
          profileSeries = row.seriesId;
          profileFrom = 'teams';
          actions.open('driver');
        }),
      );
    }
    list.append(
      h(
        'li',
        'you',
        h('span', 'plate px', mine),
        h('b', '', 'You'),
        h('span', 'stars-num px', joining ? 'Open seat' : 'Your seat'),
      ),
    );
    return list;
  }

  /** The team board's series and page (-1: the page with the picked team). */
  let boardSeries = '';
  let boardPage = -1;
  /** The team board's bottom row, drawn with the screen. */
  let boardFoot: HTMLElement[] = [];

  function teamsTab(career: Career): HTMLElement[] {
    const rows = careerBoard(career);
    const pick = rows.find((r) => rowKey(r) === picked) ?? firstPick(rows);
    boardFoot = [];
    if (!pick) return [panel('Teams', h('p', 'hub-line', 'The season is still on.'))];
    const redraw = () => actions.open('teams');
    const groups = boardGroups(rows);
    const group =
      groups.find((g) => g.seriesId === boardSeries) ??
      groups.find((g) => g.seriesId === pick.seriesId) ??
      groups[0];
    if (!group) return [];
    boardSeries = group.seriesId;
    const pages = Math.ceil(group.rows.length / TEAMS_PER_PAGE);
    const at = group.rows.indexOf(pick);
    const page = Math.min(
      pages - 1,
      boardPage >= 0 ? boardPage : at >= 0 ? Math.floor(at / TEAMS_PER_PAGE) : 0,
    );
    const list = h('div', 'team-board');
    for (const r of group.rows.slice(page * TEAMS_PER_PAGE, (page + 1) * TEAMS_PER_PAGE)) {
      const tag = rowTag(r);
      const b = h(
        'button',
        `team-row${r === pick ? ' on' : ''}${tag.kind === 'locked' ? ' off' : ''}`,
        h('b', '', makeBadge(r.make, 14), h('span', '', r.teamName)),
        h('span', 'team-row-sub', starRow(r.stars), h('small', tag.kind, tag.text)),
      ) as HTMLButtonElement;
      b.setAttribute('aria-pressed', String(r === pick));
      b.addEventListener('click', () => {
        picked = rowKey(r);
        boardPage = page;
        redraw();
      });
      list.append(b);
    }

    // Bottom row: the series with teams on the board, the page, and Sign.
    const seg = h('div', 'seg foot-pages');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Series');
    for (const g of groups) {
      const b = button('px', g.seriesName.split(' ')[0] ?? g.seriesName, () => {
        boardSeries = g.seriesId;
        boardPage = -1;
        redraw();
      });
      b.setAttribute('aria-pressed', String(g === group));
      seg.append(b);
    }
    const first = page * TEAMS_PER_PAGE + 1;
    const last = Math.min(group.rows.length, first + TEAMS_PER_PAGE - 1);
    const turn = (to: number) => () => {
      boardPage = to;
      redraw();
    };
    boardFoot.push(
      groups.length > 1 ? seg : h('span', 'foot-gap'),
      pages > 1
        ? pager(
            `${first}-${last} of ${group.rows.length}`,
            turn(page - 1),
            turn(page + 1),
            page > 0,
            page < pages - 1,
            { back: 'Earlier teams', forward: 'More teams' },
          )
        : h('span', 'foot-gap'),
    );
    const label = signLabel(pick);
    if (label) {
      const sign = button('go px hub-go', signWord(pick), () =>
        actions.nextSeason(pick.state === 'yours' ? null : pick),
      );
      sign.setAttribute('aria-label', label);
      boardFoot.push(sign);
    }

    const deal = h('p', 'hub-line', teamDealLine(pick));
    const detail = h(
      'section',
      'hub-panel team-detail',
      h('div', 'team-head', makeBadge(pick.make, 26), h('p', 'px team-name', pick.teamName)),
      h(
        'div',
        'team-meta',
        starRow(pick.stars),
        h('span', 'make-name px', MAKES[pick.make].name),
        h('span', 'tier-name', tierLine(pick)),
      ),
      h(
        'div',
        'team-split',
        h('div', '', teamFacts(career, pick)),
        h('div', '', teamLineup(career, pick)),
      ),
      deal,
    );
    return [h('div', 'hub-cols team-cols', h('section', 'hub-panel', list), detail)];
  }

  /**
   * A sponsor offer as a card: its logo and name on its color, the car in its
   * paint beside the deal's size and length, what its goals pay, then `foot`
   * (a Sign button, or a Signed tag).
   */
  function offerCard(d: SponsorDeal, foot: HTMLElement, on = false): HTMLElement {
    const fact = (label: string, value: string) =>
      h('div', '', h('dt', '', label), h('dd', 'px', value));
    const yrs = d.seasons === 1 ? '1 season' : `${d.seasons} seasons`;
    return h(
      'li',
      on ? 'offer on' : 'offer',
      sponsorBand(d.sponsor),
      h(
        'div',
        'offer-mid',
        carArt(d.sponsor, 84, 52, carNumber(PLAYER.number)),
        h('dl', 'facts', fact('Size', sponsorSize(d).replace(' sponsor', '')), fact('Deal', yrs)),
      ),
      h(
        'dl',
        'facts',
        fact('Regular goal', `+${money(d.bonus)}`),
        fact('Hard goal', `+${money(raceGoals(d, 20, 40).hard.bonus)}`),
      ),
      foot,
    );
  }

  /**
   * Pick your sponsor: the step after the team, when a career starts and
   * whenever a deal runs out. Three offers, each car in its paint.
   */
  function sponsorTab(career: Career): Node[] {
    const offers = h('ul', 'offer-cards');
    for (const d of sponsorMarket(career)) {
      offers.append(
        offerCard(
          d,
          signButton('go px', d, () => actions.pickSponsor(d)),
        ),
      );
    }
    return [
      h(
        'p',
        'hub-line lead-line',
        'Your sponsor paints the car and pays for the goal you pick before each race. Bigger ones set harder goals.',
      ),
      offers,
    ];
  }

  /** Schedule: the series shown, the round picked, and the page of weekends (-1 follows the pick). */
  let schedSeries = '';
  let schedRound = 0;
  let schedPage = -1;

  /** Schedule's bottom row (the series and the page of weekends), drawn with the screen. */
  let schedFoot: HTMLElement[] = [];

  function scheduleTab(career: Career): Node[] {
    const series = seriesFor(schedSeries || career.seriesId, career);
    schedSeries = series.id;
    if (schedRound < 1 || schedRound > series.schedule.length)
      schedRound = defaultRound(career, series);
    const redraw = () => actions.open('schedule');

    const pick = h('div', 'seg foot-series');
    pick.setAttribute('role', 'group');
    pick.setAttribute('aria-label', 'Series');
    for (const c of seriesChoices(career)) {
      const b = button(c.mine ? 'px mine' : 'px', c.label, () => {
        if (c.id === schedSeries) return;
        schedSeries = c.id;
        schedRound = 0;
        schedPage = -1;
        redraw();
      });
      b.setAttribute('aria-pressed', String(c.id === series.id));
      if (c.mine) b.setAttribute('aria-label', `${c.label}, your series`);
      pick.append(b);
    }

    // Race weekends only: off weekends filled half the list (the playtest critic).
    // Each row still shows its weekend number, so the gaps read.
    const all = weekRows(career, series).filter((w) => w.round !== null);
    const pages = Math.ceil(all.length / WEEKS_PER_PAGE);
    const page = Math.min(pages - 1, schedPage < 0 ? pageOf(Math.max(1, schedRound)) : schedPage);
    const shown = all.slice(page * WEEKS_PER_PAGE, (page + 1) * WEEKS_PER_PAGE);
    const weeks = h('ol', 'sched-weeks');
    for (const w of shown) {
      const on = w.round === schedRound;
      // Line two: the track kind and who won; on the right, how you did.
      const sub = w.winner
        ? `${w.track} · ${w.winner === 'You won' ? 'you won' : `${w.winner} won`}`
        : w.track;
      const side =
        w.winner === 'You won'
          ? h('b', 'fin won px', 'Won')
          : w.mine
            ? h('b', 'fin px', w.mine)
            : w.state === 'next'
              ? h('small', 'next', 'This weekend')
              : h('span', '', '');
      const kids = [
        h('span', 'wk px', String(w.weekend)),
        h('span', 'what', h('b', '', w.name), h('small', '', sub)),
        side,
      ];
      if (w.round === null) {
        weeks.append(h('li', 'off', ...kids));
        continue;
      }
      const b = h('button', `week ${w.state}${on ? ' on' : ''}`, ...kids);
      b.setAttribute('aria-pressed', String(on));
      const round = w.round;
      b.addEventListener('click', () => {
        schedRound = round;
        schedPage = page;
        redraw();
      });
      weeks.append(h('li', '', b));
    }
    const first = page * WEEKS_PER_PAGE + 1;
    const last = Math.min(all.length, first + WEEKS_PER_PAGE - 1);
    const turn = (to: number) => () => {
      schedPage = to;
      redraw();
    };
    schedFoot = [
      pick,
      pager(`Races ${first}-${last}`, turn(page - 1), turn(page + 1), page > 0, page < pages - 1),
    ];

    const detail = h('section', 'hub-panel sched-detail');
    const cell = (v: string, cls = 'px') => h('span', cls, v);
    const d = raceDetail(career, series, schedRound);
    if (d) {
      detail.append(
        h('h3', 'eyebrow', d.where),
        h('p', 'px team-name', d.name),
        h('p', 'hub-line sched-track', d.track),
      );
      if (d.note) detail.append(h('p', 'hub-line', d.note));
      if (d.rows.length > 0) {
        const list = h(
          'ol',
          'hub-table sched-table',
          h('li', 'head', ...['Pos', 'Car', 'Driver', 'Pts', 'Led'].map((c) => h('span', '', c))),
        );
        for (const r of topRows(d.rows, 6))
          list.append(
            h(
              'li',
              [r.me ? 'me' : '', r.pos === 1 ? 'lead' : ''].join(' ').trim(),
              cell(String(r.pos), 'n px'),
              cell(series.id === career.seriesId ? carNumber(r.num) : r.num, 'num px'),
              h('span', 'name', r.name),
              cell(String(r.points), 'pts px'),
              r.led ? h('i', 'led', 'Led') : h('span', '', ''),
            ),
          );
        detail.append(list);
      }
    }
    return [h('div', 'hub-cols sched-cols', h('section', 'hub-panel sched-list', weeks), detail)];
  }

  /** The screen last drawn, so a redraw of the same screen keeps its scroll. */
  let drawn: HubTab | null = null;

  function render(career: Career | null, difficulty: Difficulty, length: RaceLength) {
    const same = drawn === tab;
    const keep = same ? (card.querySelector('.hub-body')?.scrollTop ?? 0) : 0;
    const keepRows = same ? (card.querySelector('.stand-rows')?.scrollTop ?? -1) : -1;
    const keepBoard = same ? (card.querySelector('.team-board')?.parentElement?.scrollTop ?? 0) : 0;
    drawn = career ? tab : null;
    card.replaceChildren();
    card.classList.toggle('full', career !== null);
    if (!career) {
      card.append(...startView(difficulty, length));
      return;
    }
    const over = seasonOver(seriesOf(career), career.season);
    if (!over) overPage = 'season';
    const body = h('div', 'hub-body');
    body.append(
      ...(tab === 'race'
        ? over && overPage === 'season'
          ? [h('section', 'hub-panel', ...raceTab(career))]
          : raceTab(career)
        : tab === 'standings'
          ? standingsTab(career)
          : tab === 'schedule'
            ? scheduleTab(career)
            : tab === 'garage'
              ? garageTab(career)
              : tab === 'office'
                ? officeTab(career)
                : tab === 'staff'
                  ? staffTab(career)
                  : tab === 'deals'
                    ? dealsTab(career)
                    : tab === 'teams'
                      ? teamsTab(career)
                      : tab === 'sponsor'
                        ? sponsorTab(career)
                        : tab === 'driver'
                          ? driverTab(career)
                          : recordTab(career)),
    );
    const title =
      tab === 'race'
        ? over
          ? 'Season complete'
          : 'Next race'
        : (HUB_TABS.find((t) => t.id === tab)?.label ?? '');
    // The bottom row's action: Race on the next-race screen, Refresh on Staff hires.
    const go =
      tab === 'staff'
        ? refreshButton(career)
        : tab === 'garage'
          ? button('ghost px hub-go', 'Shops and crew chief', () => actions.open('office'))
          : tab === 'office'
            ? button('ghost px hub-go', 'Staff hires', () => actions.open('staff'))
            : tab !== 'race'
              ? null
              : over
                ? button('go px hub-go', 'Pick your team', () => actions.open('teams'))
                : career.sponsor
                  ? button('go px hub-go', 'Race', actions.race)
                  : button('go px hub-go', 'Pick your sponsor', () => actions.open('sponsor'));
    // Staff hires goes back to the Front office, like a sub-page.
    const back =
      tab === 'staff'
        ? backButton('the front office', () => actions.open('office'))
        : tab === 'driver'
          ? backButton(
              profileFrom === 'race'
                ? 'next race'
                : profileFrom === 'teams'
                  ? 'the team board'
                  : 'standings',
              () => actions.open(profileFrom),
            )
          : backButton('home', actions.back);
    card.append(
      screenTop(title, money(career.money), `Year ${career.year}`),
      body,
      screenFoot(
        back,
        ...(tab === 'standings'
          ? standingsFoot(career)
          : tab === 'driver'
            ? [
                profileFrom === 'standings' ? driverFoot(career) : h('span', ''),
                h('span', 'foot-gap'),
              ]
            : tab === 'schedule'
              ? schedFoot
              : tab === 'teams'
                ? boardFoot
                : tab === 'record'
                  ? recordFoot
                  : tab === 'deals'
                    ? [dealsFoot(career), h('span', 'foot-gap')]
                    : tab === 'race' && !over
                      ? [raceFoot(career), h('span', 'foot-gap')]
                      : tab === 'race'
                        ? overFoot(career)
                        : [h('span', 'foot-gap')]),
        go,
      ),
    );
    body.scrollTop = keep;
    // The week's headlines: drop the least newsworthy until the page fits.
    const news = card.querySelector<HTMLElement>('.news-list');
    if (news) {
      const trim = () => {
        while (body.scrollHeight > body.clientHeight + 1 && news.children.length > 1)
          news.lastElementChild?.remove();
      };
      trim();
      requestAnimationFrame(trim);
      void document.fonts?.ready.then(trim);
    }
    const rows = card.querySelector<HTMLElement>('.stand-rows');
    if (rows) {
      // First look: your row in the middle of the box; a redraw keeps the place.
      const me = rows.querySelector<HTMLElement>('.me');
      const center = () => {
        if (me) rows.scrollTop = Math.max(0, me.offsetTop - rows.clientHeight / 2);
      };
      if (same && keepRows >= 0) rows.scrollTop = keepRows;
      else {
        center();
        requestAnimationFrame(center);
      }
    }
    const board = card.querySelector('.team-board')?.parentElement;
    if (board) board.scrollTop = keepBoard;
  }

  return {
    render,
    setTab(t: HubTab) {
      // A driver's profile keeps the page it was opened from as it was.
      if (t !== tab && t !== 'driver' && tab !== 'driver') {
        picked = '';
        schedSeries = '';
        schedRound = 0;
        schedPage = -1;
        boardSeries = '';
        boardPage = -1;
        recordList = 'trophies';
        recordPage = 0;
        standSeries = '';
        standRound = -1;
        racePage = 'weekend';
        dealsPage = 'goal';
      }
      tab = t;
    },
    /** Next race on its Setup page (home's Race button comes here first). */
    showSetup() {
      this.setTab('race');
      racePage = 'setup';
    },
    /** The screen the hub shows (or would show when opened). */
    get tab(): HubTab {
      return tab;
    },
    setNotice(text: string) {
      notice = text;
    },
  };
}
