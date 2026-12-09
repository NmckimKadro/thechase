/**
 * Teams that run better at some kinds of track (Nolan, Dec 9), from their real
 * teams' 2026 Cup records by track type (Happy Hour Racing, "NASCAR stats by
 * track type: who owned each in 2026"). Levels run -1 to 1 and are keyed by
 * our team names, so the same organization carries them in every series it
 * runs. Teams not listed are even everywhere.
 */
import type { TrackKind } from '../sim';

export const TEAM_STRENGTH: Readonly<Record<string, Partial<Record<TrackKind, number>>>> = {
  // Joe Gibbs: Hamlin won 4 intermediates (5.3 average); Gibbs 4.7 and Hamlin
  // 5.1 on short tracks.
  'Average Joe Racing': { intermediate: 1, short: 1 },
  // 23XI: Reddick won the Daytona 500 and Atlanta (10.7, the best drafting
  // average) and two intermediates.
  '7/11 Racing': { superspeedway: 1, intermediate: 0.5 },
  // Penske: Logano won 3 short tracks; Blaney 9.1 on intermediates but out of
  // four of six drafting races.
  "Captain's Racing": { short: 1, intermediate: 0.5, superspeedway: -0.5 },
  // Hendrick: led laps everywhere but won little; Larson's 25.7 drafting
  // average, and no short-track wins for him or Byron's one.
  'Hen House Motorsports': { intermediate: 0.5, short: -0.5, superspeedway: -1 },
};

/** Speed per level of track-type strength (±0.3% at the most). */
export const TEAM_STRENGTH_SPEED = 0.003;

/** A team's strength at a kind of track, -1 to 1 (0 when it has none). */
export function teamStrength(teamName: string, kind: TrackKind): number {
  return TEAM_STRENGTH[teamName]?.[kind] ?? 0;
}
