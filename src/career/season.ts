/**
 * A season: the calendar, the points table and the championship. Pure data and
 * functions, so a whole season can be tested (or simulated) without a screen.
 */
import type { Series } from '../data/tour';
import { playerCar, runningOrder, type RaceState } from '../sim';

/** Points for 1st, 2nd, 3rd...; past the end of the list everyone gets 1. */
export const POINTS = [
  40, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17,
];
/** Bonus for leading at least one lap. */
export const LED_BONUS = 1;

export function pointsFor(position: number, ledALap = false): number {
  const base = POINTS[position - 1] ?? 1;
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
      r = { num, points: 0, wins: 0, top5: 0, best: 999, starts: 0 };
      table.set(num, r);
    }
    return r;
  };
  for (const res of season.results) {
    res.order.forEach((num, i) => {
      const r = row(num);
      const pos = i + 1;
      r.points += pointsFor(pos, res.led.includes(num));
      r.starts++;
      if (pos === 1) r.wins++;
      if (pos <= 5) r.top5++;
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

/** The champion once the season is over, or null. */
export function champion(series: Series, season: Season): Standing | null {
  if (!seasonOver(series, season)) return null;
  return standings(season)[0] ?? null;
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
