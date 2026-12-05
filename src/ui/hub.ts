/**
 * The career hub's words and numbers: what each tab shows, worked out from the
 * career alone. Pure, so it's tested without a page; `src/game/hub-view.ts`
 * turns it into buttons and rows.
 */
import { raceSetup, seriesOf, type Career, type RaceSetup } from '../career/career';
import { boostedRatings, chiefTip, crewChiefMarket, type CrewChief } from '../career/crew-chief';
import { overall, RATING_KEYS, type RatingKey } from '../career/driver';
import { FACILITY_KEYS, MAX_LEVEL, upgradeCost, type FacilityKey } from '../career/facilities';
import { appeal } from '../career/fans';
import { pointsPosition, seasonOver, standings } from '../career/season';
import { goalText, sponsorOffers, type SponsorDeal } from '../career/sponsor';
import { driverByNumber, PLAYER } from '../data/roster';
import { driverIn } from '../data/ladder';
import type { Series } from '../data/tour';
import { lapsFor, RACE_MINUTES } from '../data/race-length';
import { money } from '../data/purse';

export type HubTab = 'race' | 'standings' | 'garage' | 'deals';
export const HUB_TABS: readonly { id: HubTab; label: string }[] = [
  { id: 'race', label: 'Next race' },
  { id: 'standings', label: 'Standings' },
  { id: 'garage', label: 'Garage' },
  { id: 'deals', label: 'Deals' },
];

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
export function nameOf(num: string, series?: Series): string {
  if (num === PLAYER.number) return 'You';
  const d = series ? driverIn(series, num) : driverByNumber(num);
  return d ? `${d.first[0] ?? ''}. ${d.last}` : `#${num}`;
}

/** The line across the top of the hub. */
export function hubHeader(career: Career): { title: string; sub: string } {
  const series = seriesOf(career);
  const done = career.season.results.length;
  const total = series.schedule.length;
  const pts = pointsPosition(career.season, PLAYER.number);
  const round = seasonOver(series, career.season)
    ? 'Season complete'
    : `Round ${done + 1} of ${total}`;
  const standing = pts > 0 ? `, ${ordinal(pts)} in points` : '';
  return {
    title: `${series.name}, season ${career.year}`,
    sub: `${round}${standing}. ${money(career.money)} in the bank.`,
  };
}

export interface NextRaceView {
  name: string;
  track: string;
  /** "Short track, 0.5 mi. 44 laps, about 5 minutes." */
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
    detail: `${KIND_WORDS[t.kind]}, ${t.miles} mi. ${laps} laps, about ${RACE_MINUTES[career.length]} minutes.`,
    grid: `You start ${ordinal(setup.gridSpot)} of ${setup.config.fieldSize}.`,
    goal: goalText(setup.goal),
    bonus: `${money(setup.goal.bonus)} bonus from ${career.sponsor.sponsor.name}`,
    tip: career.chief ? chiefTip(career.chief, t.kind) : null,
    rivals: rivals.length > 0 ? `Rivals: ${rivals.join(', ')}. They won't give you room.` : null,
  };
}

export interface StandingRow {
  pos: number;
  num: string;
  name: string;
  points: number;
  wins: number;
  me: boolean;
}

/** The points table: the top `top` rows, plus the player if they're further back. */
export function standingsRows(career: Career, top = 8): StandingRow[] {
  const table = standings(career.season);
  const series = seriesOf(career);
  const rows = table.map((s, i) => ({
    pos: i + 1,
    num: s.num,
    name: nameOf(s.num, series),
    points: s.points,
    wins: s.wins,
    me: s.num === PLAYER.number,
  }));
  const shown = rows.slice(0, top);
  const me = rows.find((r) => r.me);
  if (me && !shown.includes(me)) shown.push(me);
  return shown;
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
  const boosted = boostedRatings(career.driver.ratings, career.chief);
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

/** The best crew chief on the market grows with the driver. */
export function chiefMarket(career: Career): CrewChief[] {
  const best = Math.min(5, 2.5 + overall(career.driver.ratings) / 2);
  return crewChiefMarket(career.seed, career.year, best);
}

export function sponsorMarket(career: Career): SponsorDeal[] {
  const stars = overall(career.driver.ratings);
  const fanZoneBoost = (career.shop.facilities.fanZone - 1) * 0.02;
  return sponsorOffers(career.seed, career.year, appeal(career.fans, stars) + fanZoneBoost);
}

export function dealLine(deal: SponsorDeal): string {
  const seasons = deal.seasons === 1 ? '1 season' : `${deal.seasons} seasons`;
  return `${money(deal.perRace)} a race, ${money(deal.bonus)} goal bonus, ${seasons}`;
}

export function chiefLine(chief: CrewChief): string {
  return `${chief.stars} ${chief.stars === 1 ? 'star' : 'stars'}, ${RATING_LABELS[chief.specialty].toLowerCase()}, ${money(chief.salary)} a season`;
}

/** The next race, or null when the season is over. */
export function nextSetup(career: Career): RaceSetup | null {
  return raceSetup(career);
}
