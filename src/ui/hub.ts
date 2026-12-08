/**
 * The career hub's words and numbers: what each tab shows, worked out from the
 * career alone. Pure, so it's tested without a page; `src/game/hub-view.ts`
 * turns it into buttons and rows.
 */
import { shortName } from '../career/identity';
import {
  carTeam,
  careerSponsorOffers,
  chiefOf,
  raceSetup,
  seriesOf,
  type Career,
  type RaceReport,
  type RaceSetup,
  type TeamTag,
} from '../career/career';
import {
  boostedRatings,
  chiefBoost,
  chiefTip,
  crewChiefMarket,
  type CrewChief,
} from '../career/crew-chief';
import { overall, RATING_KEYS, type RatingKey } from '../career/driver';
import {
  FACILITY_KEYS,
  MAX_LEVEL,
  shopBills,
  upgradeCost,
  type FacilityKey,
} from '../career/facilities';
import { playoffPicture, pointsPosition, standings, type Season } from '../career/season';
import { seasonFor } from '../career/schedule';
import { goalText, type SponsorDeal } from '../career/sponsor';
import { driverByNumber, PLAYER } from '../data/roster';
import { driverIn } from '../data/ladder';
import { seriesDrivers, type Series } from '../data/tour';
import { lapsFor } from '../data/race-length';
import { money } from '../data/purse';

export type HubTab =
  | 'race'
  | 'standings'
  | 'schedule'
  | 'garage'
  | 'office'
  | 'staff'
  | 'deals'
  | 'record'
  | 'teams'
  | 'sponsor';
export const HUB_TABS: readonly { id: HubTab; label: string }[] = [
  { id: 'race', label: 'Next race' },
  { id: 'standings', label: 'Standings' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'garage', label: 'Garage' },
  { id: 'office', label: 'Front office' },
  { id: 'staff', label: 'Staff hires' },
  { id: 'deals', label: 'Deals' },
  { id: 'record', label: 'Record' },
  { id: 'teams', label: 'Pick your team' },
  { id: 'sponsor', label: 'Pick your sponsor' },
];

/** The screens the bottom row links to, in this order, with short labels. */
const FOOT_NAV: readonly { id: HubTab; label: string }[] = [
  { id: 'standings', label: 'Standings' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'garage', label: 'Garage' },
  { id: 'office', label: 'Office' },
  { id: 'deals', label: 'Deals' },
  { id: 'record', label: 'Record' },
];

/**
 * The bottom row's links on a screen: the other main screens, so you can move
 * between them without going home. Staff hires counts as the Front office.
 * Pick your team and Pick your sponsor are steps you finish, so they get none.
 */
export function footNav(tab: HubTab): { id: HubTab; label: string }[] {
  if (tab === 'teams' || tab === 'sponsor') return [];
  const here = tab === 'staff' ? 'office' : tab;
  return FOOT_NAV.filter((n) => n.id !== here);
}

const KIND_WORDS = {
  short: 'Short track',
  intermediate: 'Intermediate',
  superspeedway: 'Superspeedway',
} as const;

export const RATING_LABELS: Record<RatingKey, string> = {
  short: 'Short tracks',
  intermediate: 'Intermediates',
  superspeedway: 'Superspeedways',
  drafting: 'Drafting',
  tireSaving: 'Tire saving',
  racecraft: 'Racecraft',
  restarts: 'Restarts',
};

export const FACILITY_LABELS: Record<FacilityKey, { name: string; does: string }> = {
  engine: { name: 'Engine shop', does: 'Top speed' },
  chassis: { name: 'Chassis shop', does: 'Tire wear and draft' },
  body: { name: 'Body shop', does: 'Less damage from contact' },
  fanZone: { name: 'Fan zone', does: 'Fans and prize money' },
};

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
};

/** A driver's display name by car number: "You" for the player. */
/** A name for a results or standings table: yours as "N. Reed", like everyone else's. */
export function tableName(career: Career, num: string, series?: Series): string {
  return num === PLAYER.number ? shortName(career.name) : nameOf(num, series);
}

export function nameOf(num: string, series?: Series): string {
  if (num === PLAYER.number) return 'You';
  const d = series ? driverIn(series, num) : driverByNumber(num);
  return d ? `${d.first[0] ?? ''}. ${d.last}` : `#${num}`;
}

export interface NextRaceView {
  name: string;
  track: string;
  /** "Short track, 0.5 mi. 44 laps." */
  detail: string;
  grid: string;
  goal: string;
  bonus: string;
  tip: string | null;
  rivals: string | null;
}

export function nextRaceView(career: Career, setup: RaceSetup): NextRaceView {
  const t = setup.track;
  const laps = lapsFor(t, career.length);
  const rivals = career.fans.rivals.map((r) => `#${r.num} ${nameOf(r.num, seriesOf(career))}`);
  return {
    name: setup.round.name,
    track: t.name,
    detail: `${KIND_WORDS[t.kind]}, ${t.miles} mi. ${laps} laps.`,
    grid: `You start ${ordinal(setup.gridSpot)} of ${setup.config.fieldSize}.`,
    goal: goalText(setup.goal),
    bonus: career.sponsor
      ? `${money(setup.goal.bonus)} bonus from ${career.sponsor.sponsor.name}`
      : 'No sponsor yet: sign one to earn a bonus.',
    tip: chiefTip(chiefOf(career), t.kind),
    rivals: rivals.length > 0 ? `Rivals: ${rivals.join(', ')}. They won't give you room.` : null,
  };
}

export interface StandingRow {
  /** Place in the table, or null before anyone has raced. */
  pos: number | null;
  num: string;
  name: string;
  /** The driver's star rating, 0.5 to 5 in half steps (yours is your overall). */
  stars: number;
  points: number;
  /** Points behind the leader (of the playoff round, during one). */
  behind: number;
  wins: number;
  top5: number;
  top10: number;
  me: boolean;
  /** The driver's team, or null for a car without one. */
  team: TeamTag | null;
  /** The last row that goes on (into the playoffs, or to the next round). */
  cut?: boolean;
}

/**
 * Which table the Standings screen shows: a series (the player's by default)
 * and how many of its races to count (all run so far by default), so you can
 * look back week by week.
 */
export interface StandingsPick {
  series?: Series;
  round?: number;
}

/** The season a pick reads: yours, or the simulated one, cut to `round` races. */
export function pickedSeason(
  career: Career,
  pick: StandingsPick = {},
): {
  series: Series;
  season: Season;
  mine: boolean;
  /** Races run in that series so far, before the cut. */
  run: number;
} {
  const own = seriesOf(career);
  const series = pick.series ?? own;
  const mine = series.id === own.id;
  const full = mine ? career.season : seasonFor(career, series);
  const run = full.results.length;
  const round = Math.max(0, Math.min(run, pick.round ?? run));
  const season = round === run ? full : { ...full, results: full.results.slice(0, round) };
  return { series, season, mine, run };
}

/**
 * The table, the whole field by default (`top` cuts it to the top rows, plus
 * the player if they're further back). During a playoff round, the drivers
 * still in it with their round points. Before the first race, the field at zero.
 */
export function standingsRows(
  career: Career,
  top = Infinity,
  pick: StandingsPick = {},
): StandingRow[] {
  const { series, season: seasonNow, mine } = pickedSeason(career, pick);
  const picture = playoffPicture(series, seasonNow);
  const table = standings(seasonNow);
  const season = new Map(table.map((s) => [s.num, s]));
  const row = (num: string, pos: number | null, points: number, lead: number) => {
    const s = season.get(num);
    const me = mine && num === PLAYER.number;
    return {
      pos,
      num,
      name: me ? shortName(career.name) : nameOf(num, series),
      stars: me ? overall(career.driver.ratings) : (driverIn(series, num)?.rating ?? 0),
      points,
      behind: lead - points,
      wins: s?.wins ?? 0,
      top5: s?.top5 ?? 0,
      top10: s?.top10 ?? 0,
      me,
      team: carTeam(career, num, series),
    };
  };
  let rows: StandingRow[];
  let cutAt = 0;
  if (picture?.stage === 'round') {
    const lead = picture.table[0]?.points ?? 0;
    rows = picture.table.map((r, i) => row(r.num, i + 1, r.points, lead));
    cutAt = picture.advance;
  } else if (table.length === 0) {
    const others = seriesDrivers(series).map((d) => d.number);
    const field = mine ? [PLAYER.number, ...others] : others;
    rows = field.slice(0, series.fieldSize).map((num) => row(num, null, 0, 0));
  } else {
    const lead = table[0]?.points ?? 0;
    rows = table.map((s, i) => row(s.num, i + 1, s.points, lead));
    cutAt = picture?.stage === 'regular' ? picture.advance : 0;
  }
  for (const r of rows) if (cutAt > 0 && r.pos === cutAt) r.cut = true;
  const shown = rows.slice(0, Math.max(top, cutAt));
  const me = rows.find((r) => r.me);
  if (me && !shown.includes(me)) shown.push(me);
  return shown;
}

/**
 * The four numbers over the standings. Your series: your place, the gap, the
 * leader, races left. Another series: the leader, second, most wins, races left.
 */
export function standingsSummary(
  career: Career,
  pick: StandingsPick = {},
): { label: string; value: string; sub: string }[] {
  const { series, season, mine } = pickedSeason(career, pick);
  const rows = standingsRows(career, Infinity, pick);
  const leader = rows[0];
  const raced = season.results.length > 0;
  const left = {
    label: 'Races left',
    value: String(Math.max(0, series.schedule.length - season.results.length)),
    sub: `of ${series.schedule.length}`,
  };
  const lead = {
    label: 'Leader',
    value: raced && leader ? String(leader.points) : '-',
    sub: raced && leader ? leader.name : 'Nobody yet',
  };
  if (!mine) {
    const second = rows[1];
    const most = [...rows].sort((a, b) => b.wins - a.wins)[0];
    return [
      lead,
      {
        label: 'Second',
        value: raced && second ? (second.behind === 0 ? 'Tied' : `-${second.behind}`) : '-',
        sub: raced && second ? second.name : 'Nobody yet',
      },
      {
        label: 'Most wins',
        value: raced && most && most.wins > 0 ? String(most.wins) : '-',
        sub: raced && most && most.wins > 0 ? most.name : 'Nobody yet',
      },
      left,
    ];
  }
  const me = rows.find((r) => r.me);
  return [
    {
      label: 'Your spot',
      value: raced && me?.pos ? `P${me.pos}` : '-',
      sub: raced && me ? `${me.points} points` : 'No races yet',
    },
    {
      label: 'Behind',
      value: raced && me ? (me.behind === 0 ? 'Lead' : String(me.behind)) : '-',
      sub: raced && me && me.behind === 0 ? 'You lead it' : 'points to the leader',
    },
    lead,
    left,
  ];
}

export interface ShopRow {
  key: FacilityKey;
  name: string;
  does: string;
  level: number;
  max: boolean;
  cost: number | null;
  canBuy: boolean;
}

export function shopRows(career: Career): ShopRow[] {
  return FACILITY_KEYS.map((key) => {
    const level = career.shop.facilities[key];
    const cost = upgradeCost(level);
    return {
      key,
      ...FACILITY_LABELS[key],
      level,
      max: level >= MAX_LEVEL,
      cost,
      canBuy: cost !== null && cost <= career.money,
    };
  });
}

/** The garage's line about the shops: what they cost to run, and that they wear. */
export function shopLine(career: Career): string {
  const bills = shopBills(career.shop.facilities, seriesOf(career).pay);
  const wear = 'Shops lose a level now and then unless you keep upgrading them.';
  if (bills === 0) return `Shops up to level 5 cost nothing to run. ${wear}`;
  return `Running the shops costs ${money(bills)} a race. Levels above 5 cost more. ${wear}`;
}

/** Under the prize on a career race's results: what came out of it. */
export function costsLine(r: Pick<RaceReport, 'salary' | 'bills'>): string {
  if (r.salary > 0 && r.bills > 0) return `Costs ${money(r.salary + r.bills)}`;
  if (r.bills > 0) return `Shop bills ${money(r.bills)}`;
  if (r.salary > 0) return `Crew chief ${money(r.salary)}`;
  return 'Prize money';
}

export interface RatingRow {
  key: RatingKey;
  label: string;
  stars: number;
  /** Stars with the crew chief's boost, when it adds any. */
  boosted: number;
  /** Progress toward the next half star, 0 to 1 (negative progress shows as 0). */
  progress: number;
}

export function ratingRows(career: Career): RatingRow[] {
  const boosted = boostedRatings(career.driver.ratings, chiefOf(career));
  return RATING_KEYS.map((key) => ({
    key,
    label: RATING_LABELS[key],
    stars: career.driver.ratings[key],
    boosted: boosted[key],
    progress: Math.max(0, career.driver.progress[key]),
  }));
}

export function driverLine(career: Career): string {
  return `Age ${career.driver.age}. ${overall(career.driver.ratings)} stars overall. ${career.fans.fans.toLocaleString('en-US')} fans, rep ${career.fans.rep}.`;
}

/** Hiring, signing and buying happen before the first race of a season. */
export function offSeason(career: Career): boolean {
  return career.season.results.length === 0;
}

/** The best crew chief on the market grows with the driver. Refresh hires draws a new list. */
export function chiefMarket(career: Career): CrewChief[] {
  const best = Math.min(5, 2.5 + overall(career.driver.ratings) / 2);
  return crewChiefMarket(career.seed, career.year, best, career.hires ?? 0);
}

/** What a chief costs, for a staff card: "11 CC a season" or "Free". */
export function chiefPrice(chief: CrewChief): string {
  return chief.salary > 0 ? `${money(chief.salary)} a season` : 'Free';
}

/** Under the staff card: what this chief does for you. */
export function staffLine(chief: CrewChief): string {
  const what = chiefSpecialty(chief).toLowerCase();
  const boost = chiefBoost(chief);
  if (boost > 0)
    return `+${boost} ${boost === 1 ? 'star' : 'stars'} in ${what}, faster progress in it and a little pace.`;
  return `Faster progress in ${what} and a little pace.`;
}

/** Under the current chief on Staff hires. */
export function hiresLine(career: Career): string {
  return chiefOf(career).salary > 0
    ? 'Leaves when you hire someone new.'
    : 'Free until you hire a crew chief.';
}

export function sponsorMarket(career: Career): SponsorDeal[] {
  return careerSponsorOffers(career);
}

export function dealLine(deal: SponsorDeal): string {
  const seasons = deal.seasons === 1 ? '1 season' : `${deal.seasons} seasons`;
  return `${sponsorSize(deal)}: ${money(deal.bonus)} for a Regular goal, ${seasons}`;
}

/** How big a sponsor is, by its level: bigger ones set harder goals and pay more. */
export function sponsorSize(deal: SponsorDeal): string {
  if (deal.level >= 0.67) return 'Big sponsor';
  if (deal.level >= 0.34) return 'Mid-size sponsor';
  return 'Small sponsor';
}

/** What a crew chief is best at: "Tire saving". */
export function chiefSpecialty(chief: CrewChief): string {
  return RATING_LABELS[chief.specialty];
}

/** The next race, or null when the season is over. */
export function nextSetup(career: Career): RaceSetup | null {
  return raceSetup(career);
}

const ROUND_NAMES = ['Round of 12', 'Round of 8', 'Championship race'];

/** Where the playoffs stand, in a line, for a series that has them; null otherwise. */
export function playoffLine(career: Career): string | null {
  const series = seriesOf(career);
  const picture = playoffPicture(series, career.season);
  if (!picture || !series.playoffs) return null;
  const me = PLAYER.number;
  if (picture.stage === 'regular') {
    const left = picture.races - picture.racesRun;
    const pos = pointsPosition(career.season, me);
    const where = pos > 0 ? ` You're ${ordinal(pos)} in points.` : '';
    return `Regular season: ${left} ${left === 1 ? 'race' : 'races'} left. The top ${picture.advance} make the playoffs.${where}`;
  }
  const name = ROUND_NAMES[picture.round] ?? `Round ${picture.round + 1}`;
  const i = picture.alive.indexOf(me);
  if (picture.stage === 'done') {
    return i === 0
      ? 'You are the champion.'
      : `Playoffs over. ${nameOf(picture.alive[0] ?? '', series)} is the champion.`;
  }
  const final = picture.round === series.playoffs.rounds.length - 1;
  const rule = final
    ? 'The best finisher of the four takes the title.'
    : `A win locks you in; the top ${picture.advance} go on. Race ${picture.racesRun + 1} of ${picture.races}.`;
  const you =
    i < 0
      ? " You're out of the playoffs."
      : final
        ? " You're in it."
        : ` You're ${ordinal(i + 1)}.`;
  return `Playoffs, ${name}. ${rule}${you}`;
}
