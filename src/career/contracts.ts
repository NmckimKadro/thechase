/**
 * Team contracts, like picking a team to coach in Retro Bowl: before each
 * season the driver looks at every team in their series and the one above,
 * best first. Teams want a driver whose stars and last season match their
 * standing, so a rookie hears from the back of the field and the powerhouses
 * open up as the driver gets better. A contract runs one to three seasons;
 * until it runs out only a stronger team, or one a series up, can buy you out.
 *
 * A team's shop comes with the seat (better teams have better shops), and the
 * levels you paid for stay with the team you leave (`Career.teamShops`).
 */
import { LADDER, nextSeries } from '../data/ladder';
import type { MakeId } from '../data/makes';
import { PLAYER } from '../data/roster';
import { STARTER_TEAMS, teamRating, type Facilities, type Series, type Team } from '../data/tour';
import { createRng, nextFloat } from '../sim';
import { appeal, type FanState } from './fans';
import { pointsPosition, standings, type Season } from './season';

export type TeamTier = 'powerhouse' | 'contender' | 'midfield' | 'backmarker';

export const TIER_NAMES: Record<TeamTier, string> = {
  powerhouse: 'Powerhouse',
  contender: 'Contender',
  midfield: 'Midfield',
  backmarker: 'Backmarker',
};

export const CONTRACTS = {
  /** Team stars run from `minStars` for the series' weakest shop to 5 for its best. */
  minStars: 1,
  /**
   * Driver stars each series' teams look for, back of the field to front, on
   * Nolan's scale: the regional tour 1 to 2.5, Trucks 2.5 to 3.5, National
   * 3 to 4, Premier 3.5 to 4.5. A team's bar runs across its series' range
   * by team stars, plus `seasonPar` for an ordinary season.
   */
  starRange: [
    [1, 2.5],
    [2.5, 3.5],
    [3, 4],
    [3.5, 4.5],
  ] as readonly (readonly [number, number])[],
  seasonPar: 1,
  /** How much last season counts with a team 0, 1, 2 or 3 series up from it. */
  seasonReach: [1, 0.5, 0.15, 0],
  /** Teams in a higher series only call after a points finish in this top share of the field. */
  moveUpFinish: 0.5,
  /** What a driver brings: stars plus last season. */
  finish: 1,
  perWin: 0.2,
  winsMax: 1,
  appeal: 0.5,
  /** Chance a team you'd suit has a seat open this year (your own team always does). */
  openSeat: 0.8,
  /** Contract lengths by tier: [shortest, longest] seasons. */
  seasons: {
    powerhouse: [2, 3],
    contender: [2, 3],
    midfield: [1, 2],
    backmarker: [1, 2],
  } as Record<TeamTier, readonly [number, number]>,
  /**
   * Salary each contract season per team star, times the series' pay (Nolan,
   * 2026-12-08: bottom teams only offer a seat, the rewards grow as you climb).
   * The regional tour pays no salary.
   */
  salaryPerStar: 6,
  /** Signing bonus per team star, times the series' pay; half to re-sign. None in the regional tour. */
  bonusPerStar: 4,
  /** Mid-contract, a team needs this many more stars than yours to buy you out. */
  buyoutStars: 1,
} as const;

/** Your team's row when it lets you go after missing the owner's goal twice (owner.ts). */
export const LET_GO = 'Let you go';

/** The player's deal: which team, and seasons left counting the current one. */
export interface Contract {
  seriesId: string;
  teamId: string;
  teamName: string;
  seasons: number;
  /** Paid at the start of each season of the deal (save version 8). */
  salary: number;
}

/** A row on the team board. */
export interface TeamRow {
  seriesId: string;
  seriesName: string;
  teamId: string;
  teamName: string;
  make: MakeId;
  facilities: Facilities;
  stars: number;
  tier: TeamTier;
  /** AI drivers on the team (the player is extra). */
  teammates: number;
  /** Their car numbers. */
  lineup: readonly string[];
  /**
   * `yours`: your team, still under contract. `resign`: your team, contract
   * up. `wants`: an offer. `locked`: not this year; `reason` says why.
   */
  state: 'yours' | 'resign' | 'wants' | 'locked';
  reason: string;
  /** Contract offered (when `resign` or `wants`). */
  seasons: number;
  /** Salary each season of the offered deal. */
  salary: number;
  /** Paid once on signing. */
  bonus: number;
}

/** What teams look at: the driver and the season just run. */
export interface DriverRecord {
  /** Overall stars. */
  stars: number;
  series: Series;
  season: Season;
  fans: FanState;
}

const half = (n: number) => Math.round(n * 2) / 2;

/** The ladder position of a series, 0 for the regional tour. */
export function seriesIndex(series: Series): number {
  return Math.max(
    0,
    LADDER.findIndex((s) => s.id === series.id),
  );
}

/** Teams that run AI drivers in a series (the regional tour's player-only entry is left out). */
function fieldTeams(series: Series): readonly Team[] {
  return series.teams.filter((t) => t.drivers.some((d) => d !== PLAYER.number));
}

/** A team's stars in its series, in half steps: the best shop gets 5. */
export function teamStars(series: Series, facilities: Facilities): number {
  const ratings = fieldTeams(series).map(teamRating);
  const lo = Math.min(...ratings);
  const hi = Math.max(...ratings);
  const r = teamRating({ id: '', name: '', make: 'crestline', drivers: [], seat: '', facilities });
  const t = hi > lo ? (r - lo) / (hi - lo) : 1;
  const lowest = CONTRACTS.minStars + 0.5;
  return Math.max(CONTRACTS.minStars, Math.min(5, half(lowest + (5 - lowest) * t)));
}

export function tierFor(stars: number): TeamTier {
  if (stars >= 4.5) return 'powerhouse';
  if (stars >= 3.5) return 'contender';
  if (stars >= 2.5) return 'midfield';
  return 'backmarker';
}

/** What a team wants from its driver, on the same scale as `driverWorth`. */
export function teamBar(series: Series, stars: number): number {
  const ranges = CONTRACTS.starRange;
  const [lo, hi] = ranges[Math.min(seriesIndex(series), ranges.length - 1)] ?? [1, 5];
  const lowest = CONTRACTS.minStars + 0.5;
  const t = Math.max(0, Math.min(1, (stars - lowest) / (5 - lowest)));
  return lo + (hi - lo) * t + CONTRACTS.seasonPar;
}

/** The season's part of what a driver brings: points finish, wins and appeal. */
/** Last season's points finish: 1 for the title, 0 for last. */
export function finishShare(rec: DriverRecord): number {
  const pos = pointsPosition(rec.season, PLAYER.number);
  if (pos <= 0) return 0;
  return 1 - (pos - 1) / Math.max(1, rec.series.fieldSize - 1);
}

export function seasonWorth(rec: DriverRecord): number {
  const me = standings(rec.season).find((s) => s.num === PLAYER.number);
  if (pointsPosition(rec.season, PLAYER.number) <= 0 || !me) return 0;
  const finish = finishShare(rec);
  return (
    CONTRACTS.finish * finish +
    Math.min(CONTRACTS.winsMax, CONTRACTS.perWin * me.wins) +
    CONTRACTS.appeal * appeal(rec.fans, rec.stars)
  );
}

/**
 * What the driver brings to a team in `to` (default: the driver's own
 * series), on the same scale as `teamBar`. A season counts for less the
 * further up the ladder the team is.
 */
export function driverWorth(rec: DriverRecord, to: Series = rec.series): number {
  const steps = Math.max(0, seriesIndex(to) - seriesIndex(rec.series));
  const reach = CONTRACTS.seasonReach[Math.min(steps, CONTRACTS.seasonReach.length - 1)] ?? 0;
  return rec.stars + reach * seasonWorth(rec);
}

/** Why a team is out of reach, in a few words. */
function lockReason(rec: DriverRecord, short: number): string {
  const need = half(Math.ceil((rec.stars + short) * 2) / 2);
  if (need <= 5) return `Needs a ${starText(need)} driver`;
  return 'Needs a title season';
}

export function starText(n: number): string {
  const whole = Math.floor(n);
  return `${whole > 0 || n === 0 ? whole : ''}${n % 1 ? '½' : ''}★`;
}

/** A well-mixed number from the career seed, the year and a team (FNV-1a, then a murmur finish). */
function teamHash(seed: number, year: number, key: string): number {
  let h = (2166136261 ^ seed ^ Math.imul(year, 2654435761)) >>> 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function seatOpen(seed: number, year: number, key: string): boolean {
  return nextFloat(createRng(teamHash(seed, year, `seat/${key}`))) < CONTRACTS.openSeat;
}

function offerSeasons(seed: number, year: number, key: string, tier: TeamTier): number {
  const [a, b] = CONTRACTS.seasons[tier];
  const rng = createRng(teamHash(seed, year, `years/${key}`));
  return a + Math.floor(nextFloat(rng) * (b - a + 1));
}

/** A signing bonus: none in the regional tour, half to re-sign. */
export function bonusFor(series: Series, stars: number, resign: boolean): number {
  if (series.id === 'regional') return 0;
  const full = Math.round(CONTRACTS.bonusPerStar * stars * series.pay);
  return resign ? Math.round(full / 2) : full;
}

/** A team's salary each season: none in the regional tour, more for better teams and series. */
export function salaryFor(series: Series, stars: number): number {
  if (series.id === 'regional') return 0;
  return Math.round(CONTRACTS.salaryPerStar * stars * series.pay);
}

/** The make a team runs: any series' team, or a starter team. */
export function teamMake(seriesId: string, teamId: string): MakeId {
  const series = LADDER.find((s) => s.id === seriesId);
  const t =
    series?.teams.find((x) => x.id === teamId) ??
    STARTER_TEAMS.find((x) => x.id === teamId) ??
    LADDER.flatMap((s) => s.teams).find((x) => x.id === teamId);
  return t?.make ?? 'crestline';
}

/**
 * The car number the player runs on a team (`Team.seat`, the real team's
 * number no AI driver takes), or null for an unknown team.
 */
export function teamSeat(seriesId: string, teamId: string): string | null {
  const series = LADDER.find((s) => s.id === seriesId);
  const t =
    series?.teams.find((x) => x.id === teamId) ?? STARTER_TEAMS.find((x) => x.id === teamId);
  return t?.seat ?? null;
}

/**
 * The numbers the player can pick on joining a team: the team's car numbers
 * (a teammate who runs the one picked takes the seat number) and its seat.
 */
export function teamNumbers(seriesId: string, teamId: string): string[] {
  const series = LADDER.find((s) => s.id === seriesId);
  const t =
    series?.teams.find((x) => x.id === teamId) ?? STARTER_TEAMS.find((x) => x.id === teamId);
  if (!t) return [];
  const own = 'drivers' in t ? t.drivers.filter((n) => n !== PLAYER.number) : [];
  return [...own, t.seat].sort((a, b) => Number(a) - Number(b));
}

/** The starter teams are only in the regional tour, and only as the player's own team. */
function currentTeamFacilities(contract: Contract, series: Series): Facilities | null {
  const t = series.teams.find((x) => x.id === contract.teamId);
  if (t) return t.facilities;
  return STARTER_TEAMS.find((x) => x.id === contract.teamId)?.facilities ?? null;
}

/**
 * The team board for the season ahead: every team in the driver's series and
 * the one above, plus any series further up where a team wants you; highest
 * series first, best team first within each.
 * `yourShop` is your current team's shop as it stands (with your upgrades).
 */
export function teamBoard(
  rec: DriverRecord,
  contract: Contract,
  yourShop: Facilities,
  seed: number,
  year: number,
  letGo = false,
): TeamRow[] {
  const here = rec.series;
  const up = nextSeries(here);
  // A team that lets you go ends the contract: anyone can sign you.
  const contractUp = contract.seasons <= 1 || letGo;
  const mineFac = currentTeamFacilities(contract, here) ?? yourShop;
  const myStars = teamStars(here, mineFac);
  const rows: TeamRow[] = [];
  // Your series and the one above always; a series further up only when a team there wants you.
  const ladder = LADDER.slice(seriesIndex(here)).reverse();
  for (const series of ladder) {
    const teams: {
      id: string;
      name: string;
      make: MakeId;
      facilities: Facilities;
      lineup: string[];
    }[] = fieldTeams(series).map((t) => ({
      id: t.id,
      name: t.name,
      make: t.make,
      facilities: t.facilities,
      lineup: t.drivers.filter((d) => d !== PLAYER.number),
    }));
    if (series === here && !teams.some((t) => t.id === contract.teamId)) {
      teams.push({
        id: contract.teamId,
        name: contract.teamName,
        make: teamMake(contract.seriesId, contract.teamId),
        facilities: yourShop,
        lineup: [],
      });
    }
    const list = teams.map((t) => {
      const mine = series === here && t.id === contract.teamId;
      const facilities = mine ? yourShop : t.facilities;
      const stars = teamStars(series, facilities);
      const tier = tierFor(stars);
      const row: TeamRow = {
        seriesId: series.id,
        seriesName: series.name,
        teamId: t.id,
        teamName: t.name,
        make: t.make,
        facilities: { ...facilities },
        stars,
        tier,
        teammates: t.lineup.length,
        lineup: t.lineup,
        state: 'locked',
        reason: '',
        seasons: 0,
        salary: 0,
        bonus: 0,
      };
      if (mine) {
        if (letGo) {
          row.reason = LET_GO;
        } else if (contractUp) {
          row.state = 'resign';
          row.seasons = offerSeasons(seed, year, `${series.id}/${t.id}`, tier);
          row.salary = salaryFor(series, stars);
          row.bonus = bonusFor(series, stars, true);
        } else {
          row.state = 'yours';
          row.seasons = contract.seasons - 1;
          row.reason = `${row.seasons} season${row.seasons === 1 ? '' : 's'} left`;
        }
        return row;
      }
      const short = teamBar(series, stars) - driverWorth(rec, series);
      const buyout = contractUp || series !== here || stars >= myStars + CONTRACTS.buyoutStars;
      const higher = seriesIndex(series) > seriesIndex(here);
      if (short > 0) row.reason = lockReason(rec, short);
      else if (higher && finishShare(rec) < CONTRACTS.moveUpFinish)
        row.reason = 'Needs a top-half season';
      else if (!buyout) row.reason = 'You are under contract';
      else if (!seatOpen(seed, year, `${series.id}/${t.id}`)) row.reason = 'No open seat';
      else {
        row.state = 'wants';
        row.seasons = offerSeasons(seed, year, `${series.id}/${t.id}`, tier);
        row.salary = salaryFor(series, stars);
        row.bonus = bonusFor(series, stars, false);
      }
      return row;
    });
    list.sort((a, b) => b.stars - a.stars || rowRating(b) - rowRating(a));
    const always = series === here || series === up;
    if (always || list.some((r) => r.state === 'wants')) rows.push(...list);
  }
  // Let go with no offer: the weakest other team in your series gives you a season.
  if (letGo && !rows.some((r) => r.state === 'wants')) {
    const backup = rows
      .filter((r) => r.seriesId === here.id && r.reason !== LET_GO)
      .sort((a, b) => a.stars - b.stars || rowRating(a) - rowRating(b))[0];
    if (backup) {
      const series = LADDER.find((s) => s.id === backup.seriesId) ?? here;
      Object.assign(backup, {
        state: 'wants',
        reason: '',
        seasons: 1,
        salary: salaryFor(series, backup.stars),
        bonus: bonusFor(series, backup.stars, false),
      });
    }
  }
  return rows;
}

/** A row's shop rating, for sorting. */
function rowRating(row: { facilities: Facilities }): number {
  const { engine, chassis, body, fanZone } = row.facilities;
  return (engine + chassis + body + fanZone) / 4;
}

/** The rows you can sign with (your team's re-sign first). */
export function teamOffers(rows: readonly TeamRow[]): TeamRow[] {
  return rows
    .filter((r) => r.state === 'resign' || r.state === 'wants')
    .sort((a, b) => (a.state === 'resign' ? -1 : b.state === 'resign' ? 1 : 0));
}
