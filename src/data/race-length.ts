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

/**
 * The fewest laps a race runs (Dec 16, the playtest critic): a pack race needs laps to work the
 * draft back after a mistake, and a road course needs a few laps to learn, so a Short race there
 * runs a little past 3 minutes.
 */
/** The least a road course race runs, in seconds of laps. */
const ROAD_MIN_SECONDS = 270;

export function minLaps(track: Track): number {
  // A long road course's laps are long: about four and a half minutes at the least, so Short and
  // Medium still differ at Hill Country (73 s a lap) and Seneca Hollow keeps its 6.
  if (track.road)
    return Math.min(
      6,
      Math.max(3, Math.round(ROAD_MIN_SECONDS / chaseLapSeconds(track, track.power ?? 1))),
    );
  return track.kind === 'superspeedway' ? 8 : 3;
}

export function lapsFor(track: Track, length: RaceLength): number {
  return Math.max(
    minLaps(track),
    Math.round((RACE_MINUTES[length] * 60) / chaseLapSeconds(track, track.power ?? 1)),
  );
}
