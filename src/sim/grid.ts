/**
 * The starting grid. There's no qualifying: each driver's grid score blends
 * their team's rating (average facility level, 1-10) with their star rating
 * for this kind of track, plus a seeded random spread. A strong veteran on a
 * good team usually starts near the front, a rookie on a weak team near the
 * back, and anyone can have a good or bad day.
 */
import { createRng, nextFloat } from './rng';

/** How the grid is set (TUNING.md, Starting grid): the team's share of the score, and the seeded spread. */
export const GRID = {
  teamWeight: 0.45,
  spread: 0.35,
} as const;

export interface GridEntry {
  /** Team rating: the average facility level, 1-10. */
  team: number;
  /** Driver star rating for this kind of track, 0.5-5. */
  stars: number;
}

export function gridScore(e: GridEntry, roll: number): number {
  const team = (Math.min(10, Math.max(1, e.team)) - 1) / 9;
  const stars = (Math.min(5, Math.max(0.5, e.stars)) - 0.5) / 4.5;
  return GRID.teamWeight * team + (1 - GRID.teamWeight) * stars + GRID.spread * (roll - 0.5);
}

/** Indices into `entries`, pole first. Same seed, same grid. */
export function startingGrid(entries: readonly GridEntry[], seed: number): number[] {
  const rng = createRng((seed ^ 0x6a09e667) >>> 0);
  const scored = entries.map((e, i) => ({ i, score: gridScore(e, nextFloat(rng)) }));
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.map((s) => s.i);
}
