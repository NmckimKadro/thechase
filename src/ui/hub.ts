/**
 * The career hub's words and numbers: what each tab shows, worked out from the
 * career alone. Pure, so it's tested without a page; `src/game/hub-view.ts`
 * turns it into buttons and rows.
 */
import { fieldOf } from '../sim';
import { rosterSeries } from '../career/silly-season';
import { kindWords } from './quick';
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
  chiefPoints,
  chiefTip,
  crewChiefMarket,
  type CrewChief,
} from '../career/crew-chief';
import {
  overall,
  overallRating,
  RATING_KEYS,
  shown,
  starProgress,
  type RatingKey,
} from '../career/driver';
import {
  FACILITY,
  FACILITY_KEYS,
  MAX_LEVEL,
  shopBills,
  upgradeCost,
  type FacilityKey,
} from '../career/facilities';
import { chasePicture, pointsPosition, standings, type Season } from '../career/season';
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
  | 'sponsor'
  | 'driver';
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
  { id: 'driver', label: 'Driver' },
  { id: 'sponsor', label: 'Pick your sponsor' },
];

export const RATING_LABELS: Record<RatingKey, string> = {
  short: 'Short tracks',
  intermediate: 'Intermediates',
  superspeedway: 'Superspeedways',
  drafting: 'Drafting',
  racecraft: 'Racecraft',
  restarts: 'Restarts',
};

export const FACILITY_LABELS: Record<FacilityKey, { name: string; does: string }> = {
  engine: { name: 'Engine shop', does: 'Top speed' },
  chassis: { name: 'Chassis shop', does: 'Handling and draft' },
  body: { name: 'Body shop', does: 'Contact damage' },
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
  /** The same facts as labels and values, for the Next race screen. */
  facts: { label: string; value: string }[];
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
    detail: `${kindWords(t)}, ${t.miles} mi. ${laps} laps.`,
    grid: `You start ${ordinal(setup.gridSpot)} of ${fieldOf(setup.config)}.`,
    facts: [
      { label: 'Track', value: kindWords(t) },
      { label: 'Length', value: `${t.miles} mi` },
      { label: 'Laps', value: String(laps) },
      { label: 'You start', value: `${ordinal(setup.gridSpot)} of ${fieldOf(setup.config)}` },
    ],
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
  /** Points behind the leader (of the Chase once it starts); null for a driver outside it. */
  behind: number | null;
  wins: number;
  top5: number;
  top10: number;
  me: boolean;
  /** The driver's team, or null for a car without one. */
  team: TeamTag | null;
  /** The last row in the Chase (or in line for it, in the regular season). */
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
  const series = rosterSeries(career, pick.series ?? own);
  const mine = series.id === own.id;
  const full = mine ? career.season : seasonFor(career, series);
  const run = full.results.length;
  const round = Math.max(0, Math.min(run, pick.round ?? run));
  const season = round === run ? full : { ...full, results: full.results.slice(0, round) };
  return { series, season, mine, run };
}

/**
 * The table, the whole field by default (`top` cuts it to the top rows, plus
 * the player if they're further back). Once the Chase starts, its drivers come
 * first with their Chase points, then everyone else by points. Before the first race, the field at zero.
 */
export function standingsRows(
  career: Career,
  top = Infinity,
  pick: StandingsPick = {},
): StandingRow[] {
  const { series, season: seasonNow, mine } = pickedSeason(career, pick);
  const picture = chasePicture(series, seasonNow);
  const table = standings(seasonNow);
  const season = new Map(table.map((s) => [s.num, s]));
  const row = (num: string, pos: number | null, points: number, lead: number | null) => {
    const s = season.get(num);
    const me = mine && num === PLAYER.number;
    return {
      pos,
      num,
      name: me ? shortName(career.name) : nameOf(num, series),
      stars: me ? overall(career.driver.ratings) : (driverIn(series, num)?.rating ?? 0),
      points,
      behind: lead === null ? null : lead - points,
      wins: s?.wins ?? 0,
      top5: s?.top5 ?? 0,
      top10: s?.top10 ?? 0,
      me,
      team: carTeam(career, num, series),
    };
  };
  let rows: StandingRow[];
  let cutAt = 0;
  if (picture && picture.stage !== 'regular') {
    const lead = picture.table[0]?.points ?? 0;
    const inIt = new Set(picture.table.map((r) => r.num));
    const rest = table.filter((s) => !inIt.has(s.num));
    rows = [
      ...picture.table.map((r, i) => row(r.num, i + 1, r.points, lead)),
      ...rest.map((s, i) => row(s.num, picture.table.length + i + 1, s.points, null)),
    ];
    cutAt = picture.table.length;
  } else if (table.length === 0) {
    const others = seriesDrivers(series).map((d) => d.number);
    const field = mine ? [PLAYER.number, ...others] : others;
    rows = field.slice(0, series.fieldSize).map((num) => row(num, null, 0, 0));
  } else {
    const lead = table[0]?.points ?? 0;
    rows = table.map((s, i) => row(s.num, i + 1, s.points, lead));
    cutAt = picture?.stage === 'regular' ? picture.size : 0;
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
    sub: raced && leader ? leader.name : 'None yet',
  };
  if (!mine) {
    const second = rows[1];
    const most = [...rows].sort((a, b) => b.wins - a.wins)[0];
    return [
      lead,
      {
        label: 'Second',
        value:
          raced && second && second.behind !== null
            ? second.behind === 0
              ? 'Tied'
              : `-${second.behind}`
            : '-',
        sub: raced && second ? second.name : 'None yet',
      },
      {
        label: 'Most wins',
        value: raced && most && most.wins > 0 ? String(most.wins) : '-',
        sub: raced && most && most.wins > 0 ? most.name : 'None yet',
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
      value:
        raced && me
          ? me.behind === null
            ? 'Out'
            : me.behind === 0
              ? 'Lead'
              : String(me.behind)
          : '-',
      sub:
        raced && me && me.behind === null
          ? 'of the Chase'
          : raced && me && me.behind === 0
            ? 'You lead it'
            : 'points to the leader',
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
  /** What one more level buys, in plain numbers. */
  gain: string;
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

/** What one level of a shop does to the car (the playtest critic: upgrades showed no effect). */
export function upgradeGain(key: FacilityKey): string {
  if (key === 'engine') return `+${pct(FACILITY.speed)} top speed`;
  if (key === 'chassis') return `+${pct(FACILITY.grip)} grip`;
  return `−${pct(FACILITY.damage)} damage`;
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
      gain: upgradeGain(key),
    };
  });
}

/** The garage's line about the shops: what they cost to run, and that they wear. */
export function shopLine(career: Career): string {
  const bills = shopBills(career.shop.facilities, seriesOf(career).pay);
  if (bills === 0) return 'Free to run up to level 5. Shops slip without upgrades.';
  return `Costs ${money(bills)} a race to run. Shops slip without upgrades.`;
}

/** Under the prize on a career race's results: what came out of it. */
export function costsLine(r: Pick<RaceReport, 'salary' | 'bills'>): string {
  // A cost reads as one (Dec 16, the playtest critic: "Crew chief 1" looked like income).
  if (r.salary > 0 && r.bills > 0) return `Costs −${money(r.salary + r.bills)}`;
  if (r.bills > 0) return `Shop bills −${money(r.bills)}`;
  if (r.salary > 0) return `Crew chief −${money(r.salary)}`;
  return 'Prize money';
}

export interface RatingRow {
  key: RatingKey;
  label: string;
  /** The rating, 0 to 100, as shown. */
  rating: number;
  /** The rating with the crew chief's boost, when it adds any. */
  boosted: number;
  /** Progress from this half star to the next, 0 to 1. */
  progress: number;
}

export function ratingRows(career: Career): RatingRow[] {
  const boosted = boostedRatings(career.driver.ratings, chiefOf(career));
  return RATING_KEYS.map((key) => ({
    key,
    label: RATING_LABELS[key],
    rating: shown(career.driver.ratings[key]),
    boosted: shown(boosted[key]),
    progress: starProgress(career.driver.ratings[key]),
  }));
}

export function driverLine(career: Career): string {
  return `Age ${career.driver.age}. overall ${overallRating(career.driver.ratings)}. ${career.fans.fans.toLocaleString('en-US')} fans, rep ${career.fans.rep}.`;
}

/** The garage's facts about the driver, each a label and a value. */
export function driverFacts(career: Career): { label: string; value: string }[] {
  return [
    { label: 'Age', value: String(career.driver.age) },
    { label: 'Fans', value: career.fans.fans.toLocaleString('en-US') },
    { label: 'Rep', value: String(career.fans.rep) },
  ];
}

/** Hiring, signing and buying happen before the first race of a season. */
export function offSeason(career: Career): boolean {
  return career.season.results.length === 0;
}

/** The best crew chief on the market grows with the driver. Refresh hires draws a new list. */
export function chiefMarket(career: Career): CrewChief[] {
  const best = Math.min(5, 2.5 + overall(career.driver.ratings) / 2);
  return crewChiefMarket(career.seed, career.year, best, career.hires ?? 0, seriesOf(career).pay);
}

/** What a chief costs, for a staff card: "88 CC a season" or "Free". */
export function chiefPrice(chief: CrewChief): string {
  return chief.salary > 0 ? `${money(chief.salary)} a season` : 'Free';
}

/** Under the staff card: what this chief does for you. */
export function staffLine(chief: CrewChief): string {
  const what = chiefSpecialty(chief).toLowerCase();
  const boost = chiefPoints(chief);
  if (boost > 0) return `+${boost} ${what} rating, faster progress in it and a little pace.`;
  return `Faster progress in ${what} and a little pace.`;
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

/** What a crew chief is best at: "Drafting". */
export function chiefSpecialty(chief: CrewChief): string {
  return RATING_LABELS[chief.specialty];
}

/** The next race, or null when the season is over. */
export function nextSetup(career: Career): RaceSetup | null {
  return raceSetup(career);
}

/** Where the Chase stands, in a line, for a series that has it; null otherwise. */
export function chaseLine(career: Career): string | null {
  const series = seriesOf(career);
  const picture = chasePicture(series, career.season);
  if (!picture) return null;
  const me = PLAYER.number;
  if (picture.stage === 'regular') {
    const left = picture.races - picture.racesRun;
    const pos = pointsPosition(career.season, me);
    const where = pos > 0 ? ` You're ${ordinal(pos)} in points.` : '';
    return `Regular season: ${left} ${left === 1 ? 'race' : 'races'} left. The top ${picture.size} make the Chase.${where}`;
  }
  const i = picture.table.findIndex((r) => r.num === me);
  if (picture.stage === 'done') {
    return i === 0
      ? 'You won the Chase. You are the champion.'
      : `The Chase is over. ${nameOf(picture.table[0]?.num ?? '', series)} is the champion.`;
  }
  const race = `The Chase, race ${picture.racesRun + 1} of ${picture.races}. Most points takes the title.`;
  if (i < 0) return `${race} You missed it this year.`;
  const lead = picture.table[0]?.points ?? 0;
  const mine = picture.table[i]?.points ?? 0;
  const gap =
    i === 0
      ? ` You lead by ${lead - (picture.table[1]?.points ?? lead)}.`
      : ` You're ${ordinal(i + 1)}, ${lead - mine} behind.`;
  return `${race}${gap}`;
}

/** A race's name after "at": "the Music City 150", but "The Handle Dirt 100" keeps its own "The". */
export function theRace(name: string): string {
  return /^the /i.test(name) ? name : `the ${name}`;
}
