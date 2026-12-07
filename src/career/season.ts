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
      r.points += pointsFor(pos, res.led.includes(num));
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

/** The champion once the season is over, or null. With playoffs, the final's best finisher. */
export function champion(series: Series, season: Season): Standing | null {
  if (!seasonOver(series, season)) return null;
  const table = standings(season);
  const picture = playoffPicture(series, season);
  if (picture?.stage === 'done') return table.find((s) => s.num === picture.alive[0]) ?? null;
  return table[0] ?? null;
}

/** A driver's row in a playoff round. */
export interface PlayoffRow {
  num: string;
  /** Regular-season win bonus plus points in this round. */
  points: number;
  /** Won a race in this round: through to the next one. */
  locked: boolean;
}

export interface PlayoffPicture {
  /** 'regular' before the playoffs, 'round' during one, 'done' after the final. */
  stage: 'regular' | 'round' | 'done';
  /** The round in play, from 0 (or the last one when done). -1 in the regular season. */
  round: number;
  /** Races run in this round (or in the regular season). */
  racesRun: number;
  /** Races in this round (or in the regular season). */
  races: number;
  /** How many go on from this round (into the playoffs, in the regular season); 1 in the final. */
  advance: number;
  /** Still in it, best first. When done, the champion is first. */
  alive: string[];
  /** This round's table, best first; empty in the regular season. */
  table: PlayoffRow[];
  /** Every playoff driver in final order once done: champion first, earliest out last. */
  order: string[];
}

/**
 * Where the playoffs stand, or null for a series without them. Each round
 * starts from the regular-season win bonus; a race win locks you into the next
 * round, and the rest go on by points. The final is one race: the best
 * finisher of the drivers left is the champion.
 */
export function playoffPicture(series: Series, season: Season): PlayoffPicture | null {
  const fmt = series.playoffs;
  if (!fmt) return null;
  const results = season.results;
  const first = fmt.rounds[0];
  if (!first) return null;
  if (results.length < fmt.regular) {
    return {
      stage: 'regular',
      round: -1,
      racesRun: results.length,
      races: fmt.regular,
      advance: first.size,
      alive: [],
      table: [],
      order: [],
    };
  }
  const regular = standings({ ...season, results: results.slice(0, fmt.regular) });
  const seed = (num: string) => regular.findIndex((r) => r.num === num);
  const bonus = (num: string) => fmt.bonusPerWin * (regular.find((r) => r.num === num)?.wins ?? 0);
  let alive = regular.slice(0, first.size).map((r) => r.num);
  const out: string[][] = [];
  let at = fmt.regular;
  for (let i = 0; i < fmt.rounds.length; i++) {
    const round = fmt.rounds[i];
    if (!round) break;
    const races = results.slice(at, at + round.races);
    const final = i === fmt.rounds.length - 1;
    const next = fmt.rounds[i + 1]?.size ?? 1;
    const table: PlayoffRow[] = alive.map((num) => ({
      num,
      points:
        bonus(num) +
        races.reduce((sum, r) => {
          const pos = r.order.indexOf(num) + 1;
          return sum + (pos > 0 ? pointsFor(pos, r.led.includes(num)) : 0);
        }, 0),
      locked: races.some((r) => r.order[0] === num),
    }));
    const finish = (num: string) => {
      const last = races[races.length - 1];
      const pos = last ? last.order.indexOf(num) : -1;
      return pos < 0 ? 999 : pos;
    };
    table.sort((a, b) =>
      final
        ? finish(a.num) - finish(b.num) || seed(a.num) - seed(b.num)
        : Number(b.locked) - Number(a.locked) || b.points - a.points || seed(a.num) - seed(b.num),
    );
    if (races.length < round.races) {
      return {
        stage: 'round',
        round: i,
        racesRun: races.length,
        races: round.races,
        advance: next,
        alive: table.map((r) => r.num),
        table,
        order: [],
      };
    }
    if (final) {
      const order = [...table.map((r) => r.num), ...out.reverse().flat()];
      return {
        stage: 'done',
        round: i,
        racesRun: races.length,
        races: round.races,
        advance: 1,
        alive: table.map((r) => r.num),
        table,
        order,
      };
    }
    out.push(table.slice(next).map((r) => r.num));
    alive = table.slice(0, next).map((r) => r.num);
    at += round.races;
  }
  return null;
}

/**
 * A driver's final place in the season, from 1: with playoffs, the playoff
 * order first and everyone else by points; otherwise the points position.
 */
export function seasonRank(series: Series, season: Season, num: string): number {
  const picture = playoffPicture(series, season);
  if (picture?.stage !== 'done') return pointsPosition(season, num);
  const rest = standings(season)
    .map((s) => s.num)
    .filter((n) => !picture.order.includes(n));
  return [...picture.order, ...rest].indexOf(num) + 1;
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
