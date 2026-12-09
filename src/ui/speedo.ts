/**
 * The speedometer, bottom middle: your speed, and when a turn is coming up (or
 * you're in one), a mark at the most speed your lane carries through it (with a
 * good swoop into it, before the turn). Over
 * the mark the car goes loose. Legend shows no mark (assists off, Nolan Dec 8):
 * you learn each turn's speed yourself. Pure, so it can be tested.
 */
import {
  baseSpeed,
  distanceToCorner,
  inCorner,
  looseMargin,
  playerCar,
  toMph,
  turnLimit,
  type RaceState,
} from '../sim';

/** ok: at or under the turn's speed. near: just over (it scrubs). over: it will go loose. */
export type SpeedoState = 'none' | 'ok' | 'near' | 'over';

export interface SpeedoReading {
  mph: number;
  /** Speed as a share of the dial, 0 to 1. */
  fill: number;
  /** Where the turn's speed sits on the dial, 0 to 1, or null with no turn coming. */
  mark: number | null;
  markMph: number;
  state: SpeedoState;
  label: string;
}

/**
 * The dial runs from DIAL_MIN to DIAL_MAX × the class's base speed: the band where racing
 * happens (Gas plus a full draft fits), so a few mph over the mark shows.
 */
export const DIAL_MIN = 0.55;
export const DIAL_MAX = 1.15;
/** The turn mark shows this many seconds before the turn, at your speed. */
export const LOOK_AHEAD = 2.5;

export function speedoReading(race: RaceState): SpeedoReading {
  const P = playerCar(race);
  const { track } = race;
  const dial = (v: number) =>
    Math.min(1, Math.max(0, (v / baseSpeed(track) - DIAL_MIN) / (DIAL_MAX - DIAL_MIN)));
  const mph = Math.round(toMph(P.v, track));
  const fill = dial(P.v);
  const turn = inCorner(track, P.s);
  const coming = turn || distanceToCorner(track, P.s) < Math.max(P.v, 1) * LOOK_AHEAD;
  const legend = race.config.difficulty === 'legend';
  if (!coming || race.phase !== 'race' || race.caution || legend) {
    return { mph, fill, mark: null, markMph: 0, state: 'none', label: '' };
  }
  // In a turn, what your line carries now; before one, what a good swoop
  // into it carries in your lane.
  const limit = turn
    ? turnLimit(race, P)
    : turnLimit(race, { ...P, s: P.s + distanceToCorner(track, P.s) + 1 }, 1);
  const markMph = Math.round(toMph(limit, track));
  const state: SpeedoState =
    P.v <= limit + 0.25
      ? 'ok'
      : P.v <= limit + looseMargin(track, race.config.difficulty)
        ? 'near'
        : 'over';
  const label = state === 'ok' ? `Turn: ${markMph} max` : turn ? 'Too fast' : 'Lift for the turn';
  return { mph, fill, mark: dial(limit), markMph, state, label };
}
