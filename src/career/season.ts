/**
 * A season: the calendar, the points table and the championship. Pure data and
 * functions, so a whole season can be tested (or simulated) without a screen.
 */
import type { ChaseFormat, Series } from '../data/tour';
import { playerCar, runningOrder, type RaceState } from '../sim';

/** Points for 1st, 2nd, 3rd...; past the end of the list everyone gets 1. */
// One less a spot all the way down to 1 for 36th, like NASCAR (Dec 16, the playtest
// critic: 20th paid 17 and 21st paid 1, a cliff in the bigger fields).
export const POINTS = [
  40, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13,
  12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1,
];
/** Bonus for leading at least one lap. */
export const LED_BONUS = 1;
/**
 * A win in a series with the Chase pays more (NASCAR's 2026 change, 40 to 55),
 * since a win no longer guarantees a place in it. Keyed by series id.
 */
export const CHASE_WIN_POINTS: Readonly<Record<string, number>> = {
  truck: 55,
  national: 55,
  premier: 55,
};

/** Points for a finish; `seriesId` picks the series' win points. */
export function pointsFor(position: number, ledALap = false, seriesId = ''): number {
  const base =
    position === 1 ? (CHASE_WIN_POINTS[seriesId] ?? POINTS[0] ?? 1) : (POINTS[position - 1] ?? 1);
  return base + (ledALap ? LED_BONUS : 0);
}

/** One finished round: car numbers in finishing order, winner first. */
export interface RoundResult {
  round: number;
  order: string[];
  /** Car numbers that led at least one lap. */
  led: string[];
}

export interface Season {
  seriesId: string;
  /** 1 for the first season of a career. */
  year: number;
  results: RoundResult[];
}

export function newSeason(series: Series, year = 1): Season {
  return { seriesId: series.id, year, results: [] };
}

/** The next race on the calendar, or null when the season is over. */
export function nextRace(series: Series, season: Season) {
  return series.schedule[season.results.length] ?? null;
}

export function seasonOver(series: Series, season: Season): boolean {
  return season.results.length >= series.schedule.length;
}

/** Record a finished race. Returns a new season; the old one is unchanged. */
export function addResult(
  series: Series,
  season: Season,
  order: readonly string[],
  led: readonly string[] = [],
): Season {
  if (seasonOver(series, season)) throw new Error('the season is over');
  const round = season.results.length + 1;
  return {
    ...season,
    results: [...season.results, { round, order: [...order], led: [...led] }],
  };
}

export interface Standing {
  num: string;
  points: number;
  wins: number;
  top5: number;
  top10: number;
  /** Best finish this season, for breaking ties. */
  best: number;
  starts: number;
}

/**
 * The points table, leader first. Ties go to more wins, then more top fives,
 * then the best finish, then the car number.
 */
export function standings(season: Season): Standing[] {
  const table = new Map<string, Standing>();
  const row = (num: string) => {
    let r = table.get(num);
    if (!r) {
      r = { num, points: 0, wins: 0, top5: 0, top10: 0, best: 999, starts: 0 };
      table.set(num, r);
    }
    return r;
  };
  for (const res of season.results) {
    res.order.forEach((num, i) => {
      const r = row(num);
      const pos = i + 1;
      r.points += pointsFor(pos, res.led.includes(num), season.seriesId);
      r.starts++;
      if (pos === 1) r.wins++;
      if (pos <= 5) r.top5++;
      if (pos <= 10) r.top10++;
      r.best = Math.min(r.best, pos);
    });
  }
  return [...table.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.wins - a.wins ||
      b.top5 - a.top5 ||
      a.best - b.best ||
      a.num.localeCompare(b.num, 'en', { numeric: true }),
  );
}

/** Where a car stands in the points, from 1, or 0 before its first start. */
export function pointsPosition(season: Season, num: string): number {
  return standings(season).findIndex((s) => s.num === num) + 1;
}

/** The champion once the season is over, or null. With the Chase, its points leader. */
export function champion(series: Series, season: Season): Standing | null {
  if (!seasonOver(series, season)) return null;
  const table = standings(season);
  const picture = chasePicture(series, season);
  if (picture?.stage === 'done') return table.find((s) => s.num === picture.table[0]?.num) ?? null;
  return table[0] ?? null;
}

/** Where the points reset to when the Chase starts. */
export const CHASE_BASE = 2000;

/**
 * Reset points for a seed, from 1: the last seed gets `CHASE_BASE`, each place
 * up adds `step`, 2nd gets 2 steps over 3rd and 1st 5 over 2nd. With NASCAR's
 * step of 5 and 16 drivers that's its 2,100, 2,075, 2,065 ... 2,000.
 */
export function chaseSeed(fmt: ChaseFormat, seed: number): number {
  const third = CHASE_BASE + fmt.step * (fmt.size - 3);
  if (seed === 1) return third + 7 * fmt.step;
  if (seed === 2) return third + 2 * fmt.step;
  return CHASE_BASE + fmt.step * (fmt.size - seed);
}

/** A driver's row in the Chase. */
export interface ChaseRow {
  num: string;
  /** Place after the regular season, from 1. */
  seed: number;
  /** Reset points plus every Chase race's points. */
  points: number;
  /** Chase races won. */
  wins: number;
}

export interface ChasePicture {
  /** 'regular' before the Chase, 'chase' during it, 'done' after the last race. */
  stage: 'regular' | 'chase' | 'done';
  /** Races run in this stage. */
  racesRun: number;
  /** Races in this stage. */
  races: number;
  /** Drivers who make (or made) the Chase. */
  size: number;
  /** The Chase table, best first (the champion first when done); empty in the regular season. */
  table: ChaseRow[];
}

/**
 * Where the Chase stands, or null for a series without it. After the regular
 * season the top `size` in points are reset to their seed's points (`chaseSeed`)
 * and add race points from there; the most points after the last race wins.
 * Ties go to more Chase wins, then the better seed.
 */
export function chasePicture(series: Series, season: Season): ChasePicture | null {
  const fmt = series.chase;
  if (!fmt) return null;
  const results = season.results;
  const chaseRaces = Math.max(0, series.schedule.length - fmt.regular);
  if (results.length < fmt.regular) {
    return {
      stage: 'regular',
      racesRun: results.length,
      races: fmt.regular,
      size: fmt.size,
      table: [],
    };
  }
  const regular = standings({ ...season, results: results.slice(0, fmt.regular) });
  const races = results.slice(fmt.regular);
  const table: ChaseRow[] = regular.slice(0, fmt.size).map((r, i) => {
    let points = chaseSeed(fmt, i + 1);
    let wins = 0;
    for (const res of races) {
      const pos = res.order.indexOf(r.num) + 1;
      if (pos > 0) points += pointsFor(pos, res.led.includes(r.num), season.seriesId);
      if (pos === 1) wins++;
    }
    return { num: r.num, seed: i + 1, points, wins };
  });
  table.sort((a, b) => b.points - a.points || b.wins - a.wins || a.seed - b.seed);
  return {
    stage: races.length >= chaseRaces ? 'done' : 'chase',
    racesRun: races.length,
    races: chaseRaces,
    size: fmt.size,
    table,
  };
}

/**
 * A driver's place in the season, from 1 (0 before their first start): once
 * the Chase starts, its drivers first in Chase order and everyone else by
 * points; otherwise the points position.
 */
export function seasonRank(series: Series, season: Season, num: string): number {
  const picture = chasePicture(series, season);
  if (!picture || picture.stage === 'regular') return pointsPosition(season, num);
  const order = picture.table.map((r) => r.num);
  const rest = standings(season)
    .map((s) => s.num)
    .filter((n) => !order.includes(n));
  return [...order, ...rest].indexOf(num) + 1;
}

/**
 * A finished race as a result: car numbers in running order when the player
 * took the flag. A player knocked out of the race (Legend damage) is last.
 */
export function raceResult(race: RaceState): { order: string[]; led: string[] } {
  const P = playerCar(race);
  let cars = runningOrder(race);
  if (race.player.out) cars = [...cars.filter((c) => c !== P), P];
  const led = race.stats.leaders
    .map((id) => race.cars[id]?.num)
    .filter((n): n is string => n !== undefined);
  return { order: cars.map((c) => c.num), led };
}
