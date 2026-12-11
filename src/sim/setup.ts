/**
 * Car setup (SETUP in tuning.ts): how a setup step and the crew chief's
 * quality change each lane's speed through the turns, the side of the track a
 * track's grooves are on, and the AI's setups by starting spot.
 */
import type { Track } from './track';
import { SETUP } from './tuning';

/** The player's setup: `step` -2 (More low) to 2 (More high), `quality` 0 (half-star chief) to 1 (5 stars). */
export interface LaneSetup {
  step: number;
  quality: number;
}

/** A crew chief's quality from stars: 0 at half a star, 1 at 5. */
export function chiefQuality(stars: number): number {
  return Math.min(1, Math.max(0, (stars - 0.5) / 4.5));
}

/** True when a track takes setups (not on superspeedways or road courses). */
export function setupMatters(track: Track): boolean {
  return track.push <= 0 && track.kind !== 'superspeedway' && !track.road;
}

/**
 * Turn speed × for `lane` (0 is the bottom, may be fractional) with a setup:
 * lanes toward the setup's side gain, the far side loses with a weak chief.
 */
export function setupFactor(lanes: number, lane: number, setup: LaneSetup | undefined): number {
  if (!setup || setup.step === 0) return 1;
  const n = Math.min(SETUP.steps, Math.abs(setup.step));
  const up = Math.min(1, Math.max(0, lane / Math.max(1, lanes - 1)));
  // How far toward the setup's side the lane is: 1 at its edge, 0 at the other.
  const toward = setup.step < 0 ? 1 - up : up;
  const q = Math.min(1, Math.max(0, setup.quality));
  const gain = n * SETUP.gain * (SETUP.weakGain + (1 - SETUP.weakGain) * q) * toward;
  // Only the far half pays, most at the far edge.
  const loss = n * SETUP.loss * (1 - q) * Math.max(0, 1 - 2 * toward);
  return 1 + gain - loss;
}

/**
 * Which way a track's grooves lean, -1 (low), 0 (the middle, or no groove)
 * or 1 (high): the average groove lane over the turns.
 */
export function grooveSide(track: Track): -1 | 0 | 1 {
  const turns = track.grooves?.filter((g): g is readonly number[] => !!g && g.length > 0) ?? [];
  if (turns.length === 0) return 0;
  const top = Math.max(1, track.lanes - 1);
  const avg =
    turns.reduce((sum, g) => sum + g.reduce((a, l) => a + l / top, 0) / g.length, 0) / turns.length;
  return avg < 0.4 ? -1 : avg > 0.6 ? 1 : 0;
}

/**
 * The setup an AI car runs from its grid spot (0 is the pole): the front of
 * the grid sets up for the groove, the back splits either way to find a lane
 * of its own, the middle runs balanced. Tracks whose groove is in the middle
 * (or that have none) run balanced. Fixed by the spot, so no seed draws.
 */
export function aiSetupStep(track: Track, spot: number, fieldSize: number): number {
  if (!setupMatters(track)) return 0;
  const side = grooveSide(track);
  // With no groove side (none, or the middle), everyone runs balanced.
  if (side === 0) return 0;
  const at = spot / Math.max(1, fieldSize);
  if (at < SETUP.aiFront) return side;
  // Half the back runs against the groove, half with it.
  if (at >= 1 - SETUP.aiBack) return spot % 2 === 0 ? -side : side;
  return 0;
}
