/**
 * Quick race picks (Nolan, 2026-12-08, from Retro Bowl's Exhibition Game):
 * a series, a driver in it (who brings their car and team) and a track, with
 * the tracks in A to Z order behind arrows. Pure: the game draws it in
 * src/game/quick-view.ts and races it in game.ts.
 */
import type { Difficulty } from '../sim';
import type { Track } from '../sim';
import { LADDER, seriesById } from '../data/ladder';
import { PLAYER, type Driver } from '../data/roster';
import { PREMIER_SERIES } from '../data/series';
import { teamOf, teamRating, type Series, type Team } from '../data/tour';
import { ALL_TRACKS } from '../data/tracks';
import type { RaceLength } from '../data/race-length';
import { FIELD_SIZES, type FieldSize } from '../game/settings';

/** The series picked, falling back to the Premier Series. */
export function quickSeries(id: string): Series {
  return seriesById(id) ?? PREMIER_SERIES;
}

/**
 * The drivers you can pick in a series: team by team, best team first, then
 * anyone without a team (the regional tour has a few).
 */
export function quickDrivers(series: Series): Driver[] {
  const out: Driver[] = [];
  for (const team of series.teams) {
    for (const num of team.drivers) {
      const d = series.drivers.find((x) => x.number === num);
      if (d && num !== PLAYER.number) out.push(d);
    }
  }
  for (const d of series.drivers) if (!out.includes(d)) out.push(d);
  return out;
}

/** The driver picked, or the series' first driver when that number isn't in it. */
export function quickDriver(series: Series, num: string): Driver {
  const list = quickDrivers(series);
  const d = list.find((x) => x.number === num) ?? list[0];
  if (!d) throw new Error(`${series.id}: no drivers`);
  return d;
}

/** The next or previous driver in the series, wrapping round. */
export function stepDriver(series: Series, num: string, dir: 1 | -1): Driver {
  const list = quickDrivers(series);
  const i = list.indexOf(quickDriver(series, num));
  return pickAt(list, i + dir);
}

/** The item at `i`, wrapping round both ways. */
function pickAt<T>(list: readonly T[], i: number): T {
  const v = list[((i % list.length) + list.length) % list.length];
  if (v === undefined) throw new Error('empty list');
  return v;
}

/** The next or previous series. */
export function stepSeries(id: string, dir: 1 | -1): Series {
  const i = LADDER.indexOf(quickSeries(id));
  return pickAt(LADDER, i + dir);
}

/** A track's name without "International Speedway" and the like, for the stepper. */
export function shortTrackName(name: string): string {
  return name.replace(/ (Motor |International )?(Speedway|Raceway|Superspeedway)$/, '');
}

/** Every track, A to Z. */
export const TRACKS_AZ: readonly Track[] = [...ALL_TRACKS].sort((a, b) =>
  a.name.localeCompare(b.name),
);

export function stepTrack(id: string, dir: 1 | -1): Track {
  const i = Math.max(
    0,
    TRACKS_AZ.findIndex((t) => t.id === id),
  );
  return pickAt(TRACKS_AZ, i + dir);
}

/** Cars on track: the field size picked, capped at everyone in the series. */
export function quickFieldCount(series: Series, size: FieldSize): number {
  return Math.min(size, quickDrivers(series).length);
}

/**
 * The other cars in the race: the best of the rest of the series by stars,
 * enough to fill the field with you in it.
 */
export function quickRoster(series: Series, num: string, size: FieldSize): Driver[] {
  const me = quickDriver(series, num);
  return quickDrivers(series)
    .filter((d) => d !== me)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, quickFieldCount(series, size) - 1);
}

/** A car's team rating for the grid: its team's shops, or one from its stars. */
export function gridTeam(series: Series, d: Driver): number {
  const team = teamOf(series, d.number);
  return team ? teamRating(team) : 1 + (d.rating - 0.5) * 2;
}

/** The team a picked driver races for, if any. */
export function driverTeam(series: Series, d: Driver): Team | undefined {
  return teamOf(series, d.number);
}

export const KIND_WORDS = {
  short: 'Short track',
  intermediate: 'Intermediate',
  superspeedway: 'Superspeedway',
} as const;

/** The kind of track in words; a road course says so (it counts as an intermediate for ratings). */
export const kindWords = (t: Pick<Track, 'kind' | 'road'>): string =>
  t.road ? 'Road course' : KIND_WORDS[t.kind];
/** The same in one word for tight rows. */
export const kindShort = (t: Pick<Track, 'kind' | 'road'>): string =>
  t.road ? 'Road course' : t.kind === 'short' ? 'Short' : KIND_WORDS[t.kind];

export const LENGTHS: readonly RaceLength[] = ['short', 'medium', 'long'];
export const LENGTH_WORDS: Record<RaceLength, string> = {
  short: 'Short',
  medium: 'Medium',
  long: 'Long',
};
export const DIFFICULTIES: readonly Difficulty[] = ['rookie', 'pro', 'legend'];
export const DIFFICULTY_WORDS: Record<Difficulty, [string, string]> = {
  rookie: ['Rookie', 'No cautions or wrecks'],
  pro: ['Pro', 'Cautions, contact hurts'],
  legend: ['Legend', 'Grudges, wrecks end races'],
};

/** Steps through a short list of choices, wrapping round. */
export function cycle<T>(list: readonly T[], now: T, dir: 1 | -1): T {
  const i = Math.max(0, list.indexOf(now));
  return pickAt(list, i + dir);
}

/** The field choices for a series, as "10 cars" and so on; a field past the series' size is the whole series. */
export function fieldWords(series: Series, size: FieldSize): string {
  return `${quickFieldCount(series, size)} cars`;
}

export { FIELD_SIZES };
