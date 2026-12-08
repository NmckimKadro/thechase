/**
 * The Schedule screen's words and numbers: the shared calendar for any series,
 * each race's result, and each series' points. Pure, so it's tested without a
 * page; `src/game/hub-view.ts` draws it.
 */
import { seriesOf, type Career } from '../career/career';
import { overall } from '../career/driver';
import { currentWeekend, raceOn, seasonFor, WEEKENDS } from '../career/schedule';
import { pointsFor } from '../career/season';
import { driverIn, LADDER, seriesById } from '../data/ladder';
import { PLAYER } from '../data/roster';
import { raceTrack, type Series } from '../data/tour';
import { nameOf, tableName } from './hub';

/** "Sand Coast International Speedway" → "Sand Coast": the place, for one short line. */
export function placeName(track: string): string {
  return track.replace(/( International)?( Motor)? (Speedway|Superspeedway|Raceway)$/, '');
}

const KIND_SHORT = {
  short: 'Short',
  intermediate: 'Intermediate',
  superspeedway: 'Superspeedway',
} as const;

/** A series' short name for the switcher: "Regional", "Truck"... */
export function seriesShort(series: Series): string {
  return series.name.split(' ')[0] ?? series.name;
}

export interface SeriesChoice {
  id: string;
  label: string;
  /** The player races in it this season. */
  mine: boolean;
}

export function seriesChoices(career: Career): SeriesChoice[] {
  return LADDER.map((s) => ({ id: s.id, label: seriesShort(s), mine: s.id === career.seriesId }));
}

export type WeekState = 'done' | 'next' | 'later' | 'off';

export interface WeekRow {
  weekend: number;
  /** The series' round that weekend, or null when it's off. */
  round: number | null;
  state: WeekState;
  /** Race name, or where the other series race when this one is off. */
  name: string;
  /** The kind of track ("Short"), or where the others race on an off weekend. */
  track: string;
  /** "#12 J. Doe" once run; "You won" when the player won. */
  winner: string | null;
  /** The player's finish when they ran it and didn't win: "P4". */
  mine: string | null;
}

/** Every weekend of the season for one series, its off weekends included. */
export function weekRows(career: Career, series: Series): WeekRow[] {
  const now = currentWeekend(career);
  const season = seasonFor(career, series);
  const top = LADDER[LADDER.length - 1] ?? series;
  const rows: WeekRow[] = [];
  for (let w = 1; w <= WEEKENDS; w++) {
    const race = raceOn(series, w);
    const host = race ?? raceOn(top, w);
    const t = host ? raceTrack(host) : null;
    if (!race) {
      rows.push({
        weekend: w,
        round: null,
        state: 'off',
        name: 'Off weekend',
        track: t ? `The others race at ${placeName(t.name)}` : '',
        winner: null,
        mine: null,
      });
      continue;
    }
    const res = season.results[race.round - 1];
    const win = res?.order[0];
    const me = res ? res.order.indexOf(PLAYER.number) + 1 : 0;
    rows.push({
      weekend: w,
      round: race.round,
      state: res ? 'done' : w === now ? 'next' : 'later',
      name: race.name,
      track: t ? KIND_SHORT[t.kind] : '',
      winner: win ? (win === PLAYER.number ? 'You won' : `#${win} ${nameOf(win, series)}`) : null,
      mine: me > 1 ? `P${me}` : null,
    });
  }
  return rows;
}

/** The round to show first: the last one run, or the first when none has. */
export function defaultRound(career: Career, series: Series): number {
  const run = seasonFor(career, series).results.length;
  return Math.max(1, run);
}

export interface ResultRow {
  pos: number;
  num: string;
  name: string;
  stars: number;
  points: number;
  led: boolean;
  me: boolean;
}

const starsOf = (career: Career, series: Series, num: string) =>
  num === PLAYER.number ? overall(career.driver.ratings) : (driverIn(series, num)?.rating ?? 0);

export interface RaceDetail {
  name: string;
  /** "Round 3 of 14 · Weekend 4" */
  where: string;
  track: string;
  /** Empty until the race has run. */
  rows: ResultRow[];
  /** When it hasn't run: what's known about it. */
  note: string | null;
}

/** One round's result, the whole field. */
export function raceDetail(career: Career, series: Series, round: number): RaceDetail | null {
  const race = series.schedule[round - 1];
  if (!race) return null;
  const t = raceTrack(race);
  const res = seasonFor(career, series).results[round - 1];
  const base = {
    name: race.name,
    where: `Round ${round} of ${series.schedule.length} · Weekend ${race.weekend}`,
    track: `${t.name}, ${KIND_SHORT[t.kind].toLowerCase()} track, ${t.miles} mi`,
  };
  if (!res) {
    const mine = series.id === career.seriesId;
    const next = race.weekend === currentWeekend(career);
    return {
      ...base,
      rows: [],
      note: mine && next ? 'Your next race.' : next ? 'Runs this weekend.' : 'Not run yet.',
    };
  }
  const rows = res.order.map((num, i) => ({
    pos: i + 1,
    num,
    name: tableName(career, num, series),
    stars: starsOf(career, series, num),
    points: pointsFor(i + 1, res.led.includes(num)),
    led: res.led.includes(num),
    me: num === PLAYER.number,
  }));
  return { ...base, rows, note: null };
}

/** Weekends on one page of the Schedule list. */
export const WEEKS_PER_PAGE = 5;

/** The page of the Schedule list that holds `weekend` (from 0). */
export function pageOf(weekend: number): number {
  return Math.max(0, Math.floor((weekend - 1) / WEEKS_PER_PAGE));
}

/**
 * The first `n` rows of a result, and yours in place of the last one when
 * you finished lower, so a short table always shows where you came home.
 */
export function topRows<T extends { me: boolean }>(rows: readonly T[], n: number): T[] {
  const top = rows.slice(0, n);
  const me = rows.find((r) => r.me);
  if (!me || top.includes(me) || n < 2) return top;
  return [...top.slice(0, n - 1), me];
}

/** The series the screen opens on: the player's. */
export function defaultSeries(career: Career): Series {
  return seriesOf(career);
}

export function seriesFor(id: string, career: Career): Series {
  return seriesById(id) ?? seriesOf(career);
}
