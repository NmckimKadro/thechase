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

/** The garage's line about the car: who paints it and where the number comes from. */
function carLine(career: Career): string {
  return `${PLAYER.sponsor.name} paints the car. You run the ${carNumber(PLAYER.number)} for ${career.contract.teamName}. When you sign with a new team, you pick one of its numbers.`;
}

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
  hiresLine,
  staffLine,
  dealLine,
  driverLine,
  HUB_TABS,
  nameOf,
  nextRaceView,
  nextSetup,
  offSeason,
  playoffLine,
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
} from '../ui/hub';
import { recordTiles, seasonLines, trophies } from '../career/trophies';
import {
  defaultRound,
  pointsView,
  raceDetail,
  seriesChoices,
  seriesFor,
  weekRows,
} from '../ui/schedule';
import { teamNumbers, teamSeat, type TeamRow } from '../career/contracts';
import { careerBoard, chiefOf, seriesOf } from '../career/career';
import { seriesById } from '../data/ladder';
import { seasonFor } from '../career/schedule';
import { makeBadge } from '../ui/make-badge';
import { MAKES } from '../data/makes';
import {
  boardGroups,
  dealLine as teamDealLine,
  firstPick,
  lineupRows,
  offersLine,
  ordinal,
  rowKey,
  rowTag,
  shopLevel,
  signLabel,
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
  /** Sign a sponsor on the Pick your sponsor screen (the step after the team). */
  pickSponsor(deal: SponsorDeal): void;
  hire(chief: CrewChief): void;
  /** Pay for a fresh list of crew chiefs. */
  refreshHires(): void;
  /** Start next season: stay put (null), re-sign, or sign with a team from `careerOffers`. */
  /** Close the season, signing `pick` (null stays put) with car `number` (one of the team's). */
  nextSeason(pick: TeamRow | null, number?: string | null): void;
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
      if (series.tier < 5 || careerBoard(career).length > 0) {
        out.push(h('h3', 'px', 'Next season'), h('p', 'hub-line', offersLine(careerBoard(career))));
      }
      return out;
    }
    const setup = nextSetup(career);
    if (!setup) return out;
    const v = nextRaceView(career, setup);
    const lines: (HTMLElement | null)[] = [
      h('h3', 'px', v.name),
      h('p', 'hub-line', h('b', '', v.track), ` ${v.detail}`),
      h('p', 'hub-line', v.grid),
      playoffLine(career) ? h('p', 'hub-line', playoffLine(career) ?? '') : null,
      h('p', 'hub-line', h('b', '', 'Sponsor goal: '), `${v.goal}. ${v.bonus}.`),
      v.tip ? h('p', 'hub-line', h('b', '', 'Crew chief: '), v.tip) : null,
      v.rivals ? h('p', 'hub-line warn', v.rivals) : null,
    ];
    for (const n of lines) if (n) out.push(n);
    return out;
  }

  /** Standings: the series shown ('' is yours) and races counted (-1 is all run). */
  let standSeries = '';
  let standRound = -1;

  function standingsPick(career: Career): StandingsPick {
    const series = seriesFor(standSeries || career.seriesId, career);
    return standRound < 0 ? { series } : { series, round: standRound };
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
    const prev = button('ghost step px', '', step(shown - 1), shown <= 0);
    prev.append(h('i', 'chev'));
    prev.setAttribute('aria-label', 'A race earlier');
    const next = button('ghost step px nc-next', '', step(shown + 1), shown >= run);
    next.append(h('i', 'chev'));
    next.setAttribute('aria-label', 'A race later');
    const label = shown === 0 ? 'Before race 1' : `After race ${shown}`;
    const week = h('div', 'foot-week', prev, h('span', 'px', label), next);
    week.setAttribute('aria-live', 'polite');
    return [pick, week];
  }

  function standingsTab(career: Career): Node[] {
    const pick = standingsPick(career);
    const tiles = h('dl', 'stats standing-tiles');
    for (const t of standingsSummary(career, pick)) {
      tiles.append(
        h('div', '', h('dt', '', t.label), h('dd', 'px', t.value), h('small', '', t.sub)),
      );
    }
    const cols = ['Pos', 'Car', 'Driver', 'Rating', 'Points', 'Behind', 'Wins', 'Top 5', 'Top 10'];
    const head = h('li', 'head', ...cols.map((c) => h('span', '', c)));
    const list = h('ol', 'hub-table full', head);
    for (const r of standingsRows(career, Infinity, pick)) {
      const n = (v: number) => (v > 0 ? String(v) : '-');
      list.append(
        h(
          'li',
          [r.me ? 'me' : '', r.cut ? 'cut' : '', r.pos === 1 ? 'lead' : ''].join(' ').trim(),
          h('span', 'n px', r.pos === null ? '-' : String(r.pos)),
          h('span', 'num px', carNumber(r.num)),
          h(
            'span',
            'name',
            h('b', '', r.name),
            r.team
              ? h('small', 'team-tag', makeBadge(r.team.make, 12), h('span', '', r.team.name))
              : null,
          ),
          r.stars > 0 ? starRow(r.stars) : h('span', '', ''),
          h('span', 'pts px', String(r.points)),
          h('span', 'px', r.pos === null ? '-' : r.behind === 0 ? 'Lead' : `-${r.behind}`),
          h('span', 'px', n(r.wins)),
          h('span', 'px', n(r.top5)),
          h('span', 'px', n(r.top10)),
        ),
      );
    }
    const { mine, season } = pickedSeason(career, pick);
    const line = mine && standRound < 0 ? playoffLine(career) : null;
    const notes = line ? [h('p', 'hub-line', line)] : [];
    if (season.results.length === 0)
      notes.push(h('p', 'hub-line', 'No races run yet. Everyone starts on zero.'));
    return [tiles, h('section', 'hub-panel', ...notes, list)];
  }

  function garageTab(career: Career): Node[] {
    const ratings = h('ul', 'hub-list ratings');
    for (const r of ratingRows(career)) {
      const bar = h('span', 'progress', h('i', ''));
      const fill = bar.firstElementChild as HTMLElement;
      fill.style.width = `${Math.round(r.progress * 100)}%`;
      ratings.append(
        h('li', '', h('div', 'what', h('b', '', r.label)), starRow(r.stars, r.boosted), bar),
      );
    }
    return [
      h(
        'div',
        'hub-cols',
        tagged(
          'car',
          panel(
            'Your car',
            h(
              'div',
              'hub-car',
              carArt(PLAYER.sponsor, 96, 60, carNumber(PLAYER.number)),
              h('p', 'hub-line', carLine(career)),
            ),
            h(
              'div',
              'garage-office',
              h('p', 'hub-line', 'The shops and your crew chief are in the Front office.'),
              button('ghost px', 'Front office', () => actions.open('office')),
            ),
          ),
        ),
        tagged(
          'driver',
          panel(
            fullName(career.name),
            h(
              'div',
              'hub-driver',
              faceArt(career.face, PLAYER.sponsor, 64),
              h('p', 'hub-line', driverLine(career)),
            ),
            ratings,
          ),
        ),
      ),
    ];
  }

  /** The three goals for the next race; the picked one in gold. */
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
        h('small', '', g.target === 1 ? 'first place' : 'or better'),
        h('span', 'goal-pay px', `+${money(g.bonus)}`),
      );
      b.setAttribute('aria-pressed', String(on));
      row.append(b);
    }
    return row;
  }

  function dealsTab(career: Career): Node[] {
    const open = offSeason(career);
    let sponsor: Node[];
    if (open) {
      // The signed deal is one of the cards, marked, so it isn't shown twice.
      const offers = h('ul', 'sponsor-cards');
      for (const d of sponsorMarket(career)) {
        const current = d.sponsor.name === career.sponsor?.sponsor.name;
        offers.append(
          h(
            'li',
            current ? 'on' : '',
            sponsorBand(d.sponsor),
            carArt(d.sponsor, 104, 60, carNumber(PLAYER.number)),
            h('small', '', dealLine(d)),
            current
              ? h('span', 'tag px', 'Signed')
              : button('ghost buy px', 'Sign', () => actions.sign(d)),
          ),
        );
      }
      // With a deal signed, this race's goal comes first so it's on screen on a phone.
      const next = career.sponsor ? nextSetup(career) : null;
      sponsor = [
        next
          ? h(
              'p',
              'hub-line',
              `${next.round.name}: you start ${ordinal(next.gridSpot)}. Your goal pays only if you make it.`,
            )
          : null,
        goalPicker(career),
        offers,
      ].filter((n): n is HTMLElement => n !== null);
    } else if (!career.sponsor) {
      sponsor = [
        h('p', 'hub-line', 'No sponsor yet.'),
        button('go px', 'Pick your sponsor', () => actions.open('sponsor')),
      ];
    } else {
      const sp = sponsorLook(career.sponsor.sponsor);
      const setup = nextSetup(career);
      const picker = goalPicker(career);
      sponsor = [
        h(
          'div',
          'sponsor-signed',
          carArt(sp, 110, 66, carNumber(PLAYER.number)),
          h(
            'div',
            '',
            h('p', 'hub-big px sponsor-name', logoBadge(sp, 28), sp.name),
            h(
              'p',
              'hub-line',
              setup
                ? `${setup.round.name}: you start ${ordinal(setup.gridSpot)}. Pick a goal. It pays only if you make it.`
                : `${dealLine(career.sponsor)}.`,
            ),
          ),
        ),
        ...(picker ? [picker] : []),
      ];
    }
    return [
      h('div', 'deals-wide', panel('Sponsor', ...sponsor)),
      open ? null : h('p', 'hub-line', 'Sponsors sign before the first race of a season.'),
    ].filter((n): n is HTMLElement => n !== null);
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
      faceArt(look.face, suit, 64, 'face-art staff-face', {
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

  function officeTab(career: Career): Node[] {
    const bars = h('ul', 'office-bars');
    for (const s of shopRows(career)) {
      const meter = h('span', 'segs');
      meter.setAttribute('role', 'img');
      meter.setAttribute('aria-label', `Level ${s.level} of 10`);
      for (let i = 1; i <= 10; i++) meter.append(h('i', i <= s.level ? 'on' : ''));
      const buy = s.max
        ? h('span', 'tag px', 'Top')
        : button('ghost buy px', money(s.cost ?? 0), () => actions.upgrade(s.key), !s.canBuy);
      if (!s.max) buy.setAttribute('aria-label', `Upgrade ${s.name} for ${money(s.cost ?? 0)}`);
      bars.append(
        h(
          'li',
          '',
          h('div', 'what', h('b', 'px', s.name), h('small', '', s.does)),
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
              h(
                'div',
                'staff-side',
                h('p', 'hub-line', staffLine(chief)),
                button('go px', 'Staff hires', () => actions.open('staff')),
              ),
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
          h('small', '', 'a season'),
        );
        foot.setAttribute('aria-label', `Hire ${c.name} for ${money(c.salary)} a season`);
        foot.addEventListener('click', () => actions.hire(c));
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
          h('p', 'hub-line', hiresLine(career)),
        ),
        panel('Available', list),
      ),
    ];
  }

  function recordTab(career: Career): Node[] {
    const tiles = h('dl', 'stats six');
    for (const t of recordTiles(career)) {
      tiles.append(h('div', '', h('dt', '', t.label), h('dd', 'px', t.value)));
    }
    const won = trophies(career);
    const shelf = h('ul', 'trophies');
    for (const t of won) {
      shelf.append(
        h(
          'li',
          t.kind,
          h('i', ''),
          h('div', 'what', h('b', '', t.title), h('small', '', t.detail)),
        ),
      );
    }
    const seasons = seasonLines(career);
    return [
      tiles,
      h(
        'div',
        'hub-cols',
        panel(
          'Trophies',
          won.length > 0
            ? shelf
            : h(
                'p',
                'hub-line',
                'Nothing on the shelf yet. Win a race, a title, or move up a series.',
              ),
        ),
        panel(
          'Seasons',
          seasons.length > 0
            ? h('ul', 'hub-seasons', ...seasons.map((line) => h('li', 'hub-line', line)))
            : h('p', 'hub-line', 'Your first season is under way.'),
        ),
      ),
    ];
  }

  /** The team board picked row, by `rowKey`. */
  let picked = '';

  /** The picked team's facts: last season's points finish, wins and shop level. */
  function teamFacts(career: Career, row: TeamRow): HTMLElement {
    const series = seriesById(row.seriesId);
    const rec = series ? teamRecord(seasonFor(career, series), row.lineup) : null;
    const fact = (label: string, value: string, unit = '') =>
      h('div', '', h('dt', '', label), h('dd', 'px', value, unit ? h('small', '', unit) : null));
    return h(
      'dl',
      'team-facts',
      fact('Points', rec?.best ? ordinal(rec.best) : '-'),
      fact('Wins', String(rec?.wins ?? 0)),
      fact('Shop', String(shopLevel(row)), '/10'),
    );
  }

  /** The number picked on the team board for the picked team (`teamNumbers`). */
  let pickedNum = '';

  /** The number you'd run on a team: yours if you're on it, else the one picked. */
  function yourNumber(row: TeamRow): string {
    if (row.state === 'yours' || row.state === 'resign') return carNumber(PLAYER.number);
    const nums = teamNumbers(row.seriesId, row.teamId);
    return nums.includes(pickedNum) ? pickedNum : (teamSeat(row.seriesId, row.teamId) ?? '');
  }

  /** The team's drivers, and your seat with them. */
  function teamLineup(career: Career, row: TeamRow): HTMLElement {
    const series = seriesById(row.seriesId);
    const list = h('ul', 'team-lineup');
    const mine = yourNumber(row);
    const seat = teamSeat(row.seriesId, row.teamId) ?? '';
    const joining = row.state !== 'yours' && row.state !== 'resign';
    for (const d of series ? lineupRows(series, row.lineup) : []) {
      const drv = series?.drivers.find((x) => x.number === d.num);
      // The teammate whose number you'd take runs the team's seat number.
      const shown = joining
        ? d.num === mine
          ? seat
          : d.num
        : row.seriesId === career.seriesId
          ? carNumber(d.num)
          : d.num;
      const plate = h('span', 'plate px', shown);
      if (drv) {
        plate.style.background = drv.sponsor.primary;
        plate.style.color = nameInk(drv.sponsor, color.ink, color.inkOnAccent);
      }
      list.append(h('li', '', plate, h('b', '', d.name), h('span', 'stars-num px', `${d.stars}★`)));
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

  /** Pick your number: one of the team's (a teammate on it moves to the seat number). */
  function numberPick(row: TeamRow): HTMLElement | null {
    if (row.state !== 'wants') return null;
    const mine = yourNumber(row);
    const wrap = h('div', 'num-pick');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Pick your number');
    for (const n of teamNumbers(row.seriesId, row.teamId)) {
      const b = button(n === mine ? 'num on px' : 'num px', n, () => {
        pickedNum = n;
        actions.open('teams');
      });
      b.setAttribute('aria-pressed', String(n === mine));
      wrap.append(b);
    }
    return h('div', 'num-choice', h('h3', 'eyebrow', 'Pick your number'), wrap);
  }

  function teamsTab(career: Career): HTMLElement[] {
    const rows = careerBoard(career);
    const pick = rows.find((r) => rowKey(r) === picked) ?? firstPick(rows);
    if (!pick) return [panel('Teams', h('p', 'hub-line', 'The season is still on.'))];
    const list = h('div', 'team-board');
    for (const g of boardGroups(rows)) {
      list.append(h('h3', 'eyebrow', g.seriesName));
      for (const r of g.rows) {
        const tag = rowTag(r);
        const b = h(
          'button',
          `team-row${r === pick ? ' on' : ''}${tag.kind === 'locked' ? ' off' : ''}`,
          h('b', '', makeBadge(r.make, 14), h('span', '', r.teamName)),
          starRow(r.stars),
          h('small', tag.kind, tag.text),
        ) as HTMLButtonElement;
        b.setAttribute('aria-pressed', String(r === pick));
        b.addEventListener('click', () => {
          if (picked !== rowKey(r)) pickedNum = '';
          picked = rowKey(r);
          actions.open('teams');
        });
        list.append(b);
      }
    }
    const label = signLabel(pick);
    const detail = h(
      'section',
      'hub-panel team-detail',
      h('h3', 'eyebrow', tierLine(pick)),
      h('div', 'team-head', makeBadge(pick.make, 26), h('p', 'px team-name', pick.teamName)),
      h('div', 'team-meta', starRow(pick.stars), h('span', 'make-name px', MAKES[pick.make].name)),
      teamFacts(career, pick),
      teamLineup(career, pick),
      numberPick(pick),
      h('p', 'hub-line', teamDealLine(pick)),
      label
        ? button('go px', label, () =>
            actions.nextSeason(
              pick.state === 'yours' ? null : pick,
              pick.state === 'wants' ? yourNumber(pick) : null,
            ),
          )
        : null,
    );
    return [h('div', 'hub-cols team-cols', h('section', 'hub-panel', list), detail)];
  }

  /**
   * Pick your sponsor: the step after the team, when a career starts and
   * whenever a deal runs out. Three offers, each car in its paint.
   */
  function sponsorTab(career: Career): Node[] {
    const offers = h('ul', 'sponsor-cards pick');
    for (const d of sponsorMarket(career)) {
      const stat = (label: string, value: Node | string) =>
        h('div', '', h('dt', '', label), h('dd', 'px', value));
      const yrs = d.seasons === 1 ? '1 season' : `${d.seasons} seasons`;
      offers.append(
        h(
          'li',
          '',
          sponsorBand(d.sponsor),
          carArt(d.sponsor, 118, 70, carNumber(PLAYER.number)),
          h(
            'dl',
            'deal-stats',
            stat('Size', sponsorSize(d).replace(' sponsor', '')),
            stat('Regular', money(d.bonus)),
            stat('Hard', money(raceGoals(d, 20, 40).hard.bonus)),
            stat('Deal', yrs),
          ),
          button('go px', `Sign ${d.sponsor.name.split(' ')[0] ?? ''}`, () =>
            actions.pickSponsor(d),
          ),
        ),
      );
    }
    return [
      h(
        'section',
        'hub-panel',
        h('h3', 'eyebrow', 'Three sponsors want your car'),
        h(
          'p',
          'hub-line',
          'Your sponsor paints the car. Before each race you pick a goal, and they pay when you make it. Bigger sponsors set harder goals.',
        ),
        offers,
      ),
    ];
  }

  /** Schedule: the series shown, the round picked, and race result or points. */
  let schedSeries = '';
  let schedRound = 0;
  let schedShow: 'result' | 'points' = 'result';
  /** A new series or pick: the lists start from the top (or the picked week) again. */
  let schedMoved = { weeks: false, detail: false };

  /** Schedule's series buttons, drawn with the screen and shown in the bottom row. */
  let schedPick: HTMLElement | null = null;

  function scheduleTab(career: Career): Node[] {
    const series = seriesFor(schedSeries || career.seriesId, career);
    schedSeries = series.id;
    if (schedRound < 1 || schedRound > series.schedule.length)
      schedRound = defaultRound(career, series);
    const redraw = () => actions.open('schedule');

    const pick = h('div', 'seg sched-series foot-series');
    pick.setAttribute('role', 'group');
    pick.setAttribute('aria-label', 'Series');
    for (const c of seriesChoices(career)) {
      const b = h(
        'button',
        '',
        h('b', 'px', c.label),
        c.mine ? h('span', '', 'Your series') : null,
      );
      b.setAttribute('aria-pressed', String(c.id === series.id));
      b.addEventListener('click', () => {
        if (c.id === schedSeries) return;
        schedSeries = c.id;
        schedRound = 0;
        schedMoved = { weeks: true, detail: true };
        redraw();
      });
      pick.append(b);
    }

    const weeks = h('ol', 'sched-weeks');
    for (const w of weekRows(career, series)) {
      const on = w.round === schedRound && schedShow === 'result';
      const side =
        w.state === 'off'
          ? h('small', '', '')
          : w.winner
            ? h('small', 'win', w.mine ? `${w.winner} · ${w.mine}` : w.winner)
            : h(
                'small',
                w.state === 'next' ? 'next' : '',
                w.state === 'next' ? 'This weekend' : '',
              );
      const kids = [
        h('span', 'wk px', String(w.weekend)),
        h('span', 'what', h('b', '', w.name), h('small', '', w.track)),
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
        schedShow = 'result';
        schedMoved.detail = true;
        redraw();
      });
      weeks.append(h('li', '', b));
    }

    const show = h('div', 'seg compact sched-show');
    show.setAttribute('role', 'group');
    show.setAttribute('aria-label', 'Show');
    for (const [id, label] of [
      ['result', 'Race result'],
      ['points', 'Points'],
    ] as const) {
      const b = h('button', '', h('b', 'px', label));
      b.setAttribute('aria-pressed', String(schedShow === id));
      b.addEventListener('click', () => {
        schedShow = id;
        schedMoved.detail = true;
        redraw();
      });
      show.append(b);
    }

    const detail = h('section', 'hub-panel sched-detail', show);
    const cell = (v: string, cls = 'px') => h('span', cls, v);
    if (schedShow === 'points') {
      const p = pointsView(career, series);
      detail.append(h('h3', 'eyebrow', series.name), h('p', 'hub-line', p.line));
      if (p.rows.length > 0) {
        const list = h(
          'ol',
          'hub-table sched-table',
          h(
            'li',
            'head',
            ...['Pos', 'Car', 'Driver', 'Rating', 'Pts', 'Wins'].map((c) => h('span', '', c)),
          ),
        );
        for (const r of p.rows)
          list.append(
            h(
              'li',
              [r.me ? 'me' : '', r.pos === 1 ? 'lead' : ''].join(' ').trim(),
              cell(String(r.pos), 'n px'),
              cell(series.id === career.seriesId ? carNumber(r.num) : r.num, 'num px'),
              h('span', 'name', r.name),
              r.stars > 0 ? starRow(r.stars) : h('span', '', ''),
              cell(String(r.points), 'pts px'),
              cell(r.wins > 0 ? String(r.wins) : '-'),
            ),
          );
        detail.append(list);
      }
    } else {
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
            h(
              'li',
              'head',
              ...['Pos', 'Car', 'Driver', 'Rating', 'Pts', 'Led'].map((c) => h('span', '', c)),
            ),
          );
          for (const r of d.rows)
            list.append(
              h(
                'li',
                [r.me ? 'me' : '', r.pos === 1 ? 'lead' : ''].join(' ').trim(),
                cell(String(r.pos), 'n px'),
                cell(series.id === career.seriesId ? carNumber(r.num) : r.num, 'num px'),
                h('span', 'name', r.name),
                r.stars > 0 ? starRow(r.stars) : h('span', '', ''),
                cell(String(r.points), 'pts px'),
                r.led ? h('i', 'led', 'Led') : h('span', '', ''),
              ),
            );
          detail.append(list);
        }
      }
    }
    // The series buttons sit in the bottom row, as on Standings.
    schedPick = pick;
    return [h('div', 'hub-cols sched-cols', h('section', 'hub-panel sched-list', weeks), detail)];
  }

  /** The screen last drawn, so a redraw of the same screen keeps its scroll. */
  let drawn: HubTab | null = null;

  function render(career: Career | null, difficulty: Difficulty, length: RaceLength) {
    const same = drawn === tab;
    const keep = same ? (card.querySelector('.hub-body')?.scrollTop ?? 0) : 0;
    const keepBoard = same ? (card.querySelector('.team-board')?.parentElement?.scrollTop ?? 0) : 0;
    const keepWeeks =
      same && !schedMoved.weeks ? (card.querySelector('.sched-list')?.scrollTop ?? -1) : -1;
    const keepDetail =
      same && !schedMoved.detail ? (card.querySelector('.sched-detail')?.scrollTop ?? 0) : 0;
    schedMoved = { weeks: false, detail: false };
    drawn = career ? tab : null;
    card.replaceChildren();
    card.classList.toggle('full', career !== null);
    if (!career) {
      card.append(...startView(difficulty, length));
      return;
    }
    const over = seasonOver(seriesOf(career), career.season);
    const body = h('div', 'hub-body');
    body.append(
      ...(tab === 'race'
        ? [h('section', 'hub-panel', ...raceTab(career))]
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
        : backButton('home', actions.back);
    card.append(
      screenTop(title, money(career.money), `Y${career.year}`),
      body,
      screenFoot(
        back,
        ...(tab === 'standings'
          ? standingsFoot(career)
          : tab === 'schedule' && schedPick
            ? [schedPick]
            : [h('span', 'foot-gap')]),
        go,
      ),
    );
    body.scrollTop = keep;
    const board = card.querySelector('.team-board')?.parentElement;
    if (board) board.scrollTop = keepBoard;
    const weeks = card.querySelector<HTMLElement>('.sched-list');
    if (weeks) {
      if (keepWeeks >= 0) weeks.scrollTop = keepWeeks;
      else {
        // First look: the picked round in the middle of the list, once the
        // screen is showing and has a size.
        const center = () => {
          const on = weeks.querySelector<HTMLElement>('.week.on, .week.next');
          if (on) weeks.scrollTop = Math.max(0, on.offsetTop - weeks.clientHeight / 2);
        };
        center();
        requestAnimationFrame(center);
      }
    }
    const detail = card.querySelector<HTMLElement>('.sched-detail');
    if (detail) detail.scrollTop = keepDetail;
  }

  return {
    render,
    setTab(t: HubTab) {
      if (t !== tab) {
        picked = '';
        schedSeries = '';
        schedRound = 0;
        standSeries = '';
        standRound = -1;
        schedShow = 'result';
      }
      tab = t;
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
