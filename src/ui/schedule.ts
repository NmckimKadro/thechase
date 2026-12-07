/**
 * The Schedule screen's words and numbers: the shared calendar for any series,
 * each race's result, and each series' points. Pure, so it's tested without a
 * page; `src/game/hub-view.ts` draws it.
 */
import { seriesOf, type Career } from '../career/career';
import { overall } from '../career/driver';
import { currentWeekend, raceOn, seasonFor, WEEKENDS } from '../career/schedule';
import { champion, playoffPicture, pointsFor, standings } from '../career/season';
import { driverIn, LADDER, seriesById } from '../data/ladder';
import { PLAYER } from '../data/roster';
import { raceTrack, type Series } from '../data/tour';
import { nameOf } from './hub';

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
  /** The player's finish when they ran it and didn't win: "you P4". */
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
        track: t ? `The others race at ${t.name}` : '',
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
      mine: me > 1 ? `you P${me}` : null,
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
    name: nameOf(num, series),
    stars: starsOf(career, series, num),
    points: pointsFor(i + 1, res.led.includes(num)),
    led: res.led.includes(num),
    me: num === PLAYER.number,
  }));
  return { ...base, rows, note: null };
}

export interface PointsRow {
  pos: number;
  num: string;
  name: string;
  stars: number;
  points: number;
  wins: number;
  me: boolean;
}

export interface PointsView {
  /** "Champion: #7 R. Hale" once the season is over, the playoff round during one. */
  line: string;
  rows: PointsRow[];
}

/** A series' points table so far. */
export function pointsView(career: Career, series: Series): PointsView {
  const season = seasonFor(career, series);
  const table = standings(season);
  const rows = table.map((s, i) => ({
    pos: i + 1,
    num: s.num,
    name: nameOf(s.num, series),
    stars: starsOf(career, series, s.num),
    points: s.points,
    wins: s.wins,
    me: s.num === PLAYER.number,
  }));
  const champ = champion(series, season);
  const picture = playoffPicture(series, season);
  const run = season.results.length;
  const line = champ
    ? `Champion: ${champ.num === PLAYER.number ? 'you' : `#${champ.num} ${nameOf(champ.num, series)}`}.`
    : picture?.stage === 'round'
      ? `Playoffs: ${picture.alive.length} drivers left.`
      : run === 0
        ? 'No races run yet.'
        : `After ${run} of ${series.schedule.length} races.`;
  return { line, rows };
}

/** The series the screen opens on: the player's. */
export function defaultSeries(career: Career): Series {
  return seriesOf(career);
}

export function seriesFor(id: string, career: Career): Series {
  return seriesById(id) ?? seriesOf(career);
}

/** The home tile's number and line. */
export function scheduleTile(career: Career): { value: string; sub: string } {
  const now = currentWeekend(career);
  if (now > WEEKENDS) return { value: 'Done', sub: 'Every result, all four series' };
  const others = LADDER.filter((s) => s.id !== career.seriesId && raceOn(s, now)).map(seriesShort);
  return {
    value: `Wk ${now}`,
    sub:
      others.length === LADDER.length - 1
        ? 'All four series race'
        : others.length === 0
          ? 'Only your series races'
          : `${others.join(' and ')} race too`,
  };
}
