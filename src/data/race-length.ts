/**
 * Race length: the player picks how long a race takes, not how many laps. Each
 * track turns minutes into laps from its lap time in the steering race, so a
 * Short race is about 5 minutes anywhere.
 */
import type { Track } from '../sim';
import { steerLapSeconds } from '../steer/model';

export type RaceLength = 'short' | 'medium' | 'long';

export const RACE_LENGTHS: readonly RaceLength[] = ['short', 'medium', 'long'];

/** What the game calls each length. The minutes stay behind the scenes. */
export const RACE_LENGTH_NAMES: Record<RaceLength, string> = {
  short: 'Short',
  medium: 'Medium',
  long: 'Long',
};

export const RACE_MINUTES: Record<RaceLength, number> = { short: 5, medium: 10, long: 15 };

/** About how long a lap of the race takes on this track (a class track carries its power). */
export function lapSeconds(track: Track): number {
  return steerLapSeconds(track, track.power ?? 1);
}

export function lapsFor(track: Track, length: RaceLength): number {
  return Math.max(3, Math.round((RACE_MINUTES[length] * 60) / lapSeconds(track)));
}
