/**
 * Car setup: a step from -2 (built for the bottom of the track) to 2 (built
 * for the wall) and the crew chief's quality. The race reads it as grip by
 * where on the track the car runs (`setupGrip` in src/chase/sim.ts).
 */
import type { Track } from './track';

/** The steps either side of balanced. */
export const SETUP_STEPS_EACH_WAY = 2;

/** Your setup: `step` -2 (More low) to 2 (More high), `quality` 0 (half-star chief) to 1 (5 stars). */
export interface TrackSetup {
  step: number;
  quality: number;
}

/** A crew chief's quality from stars: 0 at half a star, 1 at 5. */
export function chiefQuality(stars: number): number {
  return Math.min(1, Math.max(0, (stars - 0.5) / 4.5));
}

/** True when a track takes setups (not on superspeedways or road courses). */
export function setupMatters(track: Pick<Track, 'kind' | 'road'>): boolean {
  return track.kind !== 'superspeedway' && !track.road;
}
