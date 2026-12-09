/**
 * The weekly crew race (Nolan, 2026-12-09): one race a week, the same for
 * everyone (track, series, car, grid, seed), Pro, Short, 20 cars. Run it as
 * often as you like; your best finish goes on your crew's board, the best lap
 * in that race breaking ties. This is the pure part: which race a week gets,
 * and the words and rows for the screens.
 */
import { LADDER } from '../data/ladder';
import type { RaceLength } from '../data/race-length';
import type { Driver } from '../data/roster';
import type { Series } from '../data/tour';
import type { Board, WeekBest, WeekRow } from '../online/client';
import { weekEnd } from '../online/week';
import type { Difficulty } from '../sim';
import type { Track } from '../sim/track';
import { quickDrivers, TRACKS_AZ } from './quick';
import { placeName, seriesShort } from './schedule';

export const WEEKLY_FIELD = 20;
export const WEEKLY_LENGTH: RaceLength = 'short';
export const WEEKLY_DIFFICULTY: Difficulty = 'pro';

export interface WeeklyRace {
  week: number;
  seed: number;
  series: Series;
  /** The base track (the game applies the series' car class). */
  track: Track;
  /** The car everyone drives: a mid-pack driver of the series. */
  driver: Driver;
  /** The rest of the field: the best of the series. */
  field: Driver[];
}

/** A well-mixed 32-bit number from an integer. */
function mix(n: number): number {
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Every track once, in a fixed shuffled order, so each comes up once in 20 weeks. */
const ORDER: readonly Track[] = (() => {
  const list = [...TRACKS_AZ];
  for (let i = list.length - 1; i > 0; i--) {
    const j = mix(1000 + i) % (i + 1);
    [list[i], list[j]] = [list[j] as Track, list[i] as Track];
  }
  return list;
})();

const at = <T>(list: readonly T[], i: number): T => {
  const v = list[((i % list.length) + list.length) % list.length];
  if (v === undefined) throw new Error('empty list');
  return v;
};

/** The race for a week. */
export function weeklyRace(week: number): WeeklyRace {
  const track = at(ORDER, week);
  // A different series each week, shifted each time round the tracks.
  const series = at(LADDER, week + Math.floor(week / ORDER.length));
  const byStars = [...quickDrivers(series)].sort(
    (a, b) => b.rating - a.rating || a.number.localeCompare(b.number),
  );
  const size = Math.min(WEEKLY_FIELD, byStars.length);
  const driver = at(byStars, Math.floor(size * 0.6));
  const field = byStars.filter((d) => d !== driver).slice(0, size - 1);
  return { week, seed: mix(week), series, track, driver, field };
}

/** "Sand Coast", "Truck Series" and "Short race, 20 cars, Pro". */
export function weeklyTitle(w: WeeklyRace): { track: string; series: string; terms: string } {
  return {
    track: placeName(w.track.name),
    series: `${seriesShort(w.series)} Series`,
    terms: `Short race, ${w.field.length + 1} cars, Pro`,
  };
}

/** "3 days left", "Last day", "5 h left" or "Ends in 20 min". */
export function weekLeft(week: number, now: number): string {
  const ms = weekEnd(week) - now;
  if (ms <= 0) return 'Over';
  const hours = ms / 3600000;
  if (hours < 1) return `Ends in ${Math.max(1, Math.ceil(ms / 60000))} min`;
  if (hours < 24) return `${Math.ceil(hours)} h left`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Last day' : `${days} days left`;
}

export interface WeeklyRow {
  rank: number;
  name: string;
  face: number;
  finish: string;
  /** "Best lap 21.43, 3 tries". */
  note: string;
  me: boolean;
}

const tries = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'}`;

/** A crew's board this week, best first. */
export function weeklyRows(board: Board, myId: string, max = 5): WeeklyRow[] {
  const rows = (board.week?.rows ?? []).map((r: WeekRow, i): WeeklyRow => ({
    rank: i + 1,
    name: r.name,
    face: r.face,
    finish: `P${r.finish}`,
    note: [r.bestLap > 0 ? `Best lap ${r.bestLap.toFixed(2)}` : '', tries(r.tries)]
      .filter(Boolean)
      .join(', '),
    me: r.id === myId,
  }));
  if (rows.length <= max) return rows;
  const top = rows.slice(0, max);
  const mine = rows.find((r) => r.me);
  return mine && !top.includes(mine) ? [...top.slice(0, max - 1), mine] : top;
}

/** Your best this week, from the device (it may not have reached the server yet). */
export function myWeekLine(best: WeekBest | null, week: number): string {
  if (!best || best.week !== week) return 'You haven’t run it yet.';
  return `Your best: P${best.finish} of ${best.field}, ${tries(best.tries)}.`;
}

/** "Last week Darian Cole won it, P2." or ''. */
export function lastWinnerLine(board: Board): string {
  const w = board.week?.last;
  return w ? `Last week ${w.name} won it, P${w.finish}.` : '';
}

/** Where you stand in a crew after a run: "1st in Friday Night" or ''. */
export function crewPlace(board: Board, myId: string): string {
  const rows = board.week?.rows ?? [];
  const i = rows.findIndex((r) => r.id === myId);
  if (i < 0) return '';
  const n = i + 1;
  const suffix =
    n % 10 === 1 && n !== 11
      ? 'st'
      : n % 10 === 2 && n !== 12
        ? 'nd'
        : n % 10 === 3 && n !== 13
          ? 'rd'
          : 'th';
  return `${n}${suffix} of ${rows.length} in ${board.name}`;
}
