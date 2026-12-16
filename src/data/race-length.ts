/**
 * Race length: the player picks how long a race takes, not how many laps. Each
 * track turns minutes into laps from its typical lap time, so a Short race is
 * about 3 minutes anywhere. The lap time is the chase-view race's (`chaseLapSeconds`).
 */
import type { Track } from '../sim';
import { chaseLapSeconds } from '../chase/sim';

export type RaceLength = 'short' | 'medium' | 'long';

export const RACE_LENGTHS: readonly RaceLength[] = ['short', 'medium', 'long'];

/** What the game calls each length. The minutes stay behind the scenes. */
export const RACE_LENGTH_NAMES: Record<RaceLength, string> = {
  short: 'Short',
  medium: 'Medium',
  long: 'Long',
};

// Nolan, Dec 16: races felt long (13 laps of Sunflower took 6.5 minutes); Short is now about 3.
export const RACE_MINUTES: Record<RaceLength, number> = { short: 3, medium: 6, long: 10 };

export function lapsFor(track: Track, length: RaceLength): number {
  return Math.max(
    3,
    Math.round((RACE_MINUTES[length] * 60) / chaseLapSeconds(track, track.power ?? 1)),
  );
}
