/**
 * The weekly crew race's calendar (Nolan, 2026-12-09): one race a week, the
 * same for every player, so a crew's best finishes line up on one board.
 * Shared by the server (which week a result counts for) and the game.
 *
 * A week runs Monday 08:00 UTC to the next Monday 08:00 UTC, which is late
 * Sunday night across the US, so the race "ends Sunday night".
 */

export const WEEK_MS = 7 * 24 * 3600 * 1000;
/** Monday 1970-01-05 08:00 UTC: the start of week 0. */
const WEEK_ZERO = Date.UTC(1970, 0, 5, 8);
/** A race finished just after the week turned still counts for the week it started in. */
export const WEEK_GRACE_MS = 2 * 3600 * 1000;

/** The week a moment falls in, counted from week 0. */
export function weekIndex(ms: number): number {
  return Math.floor((ms - WEEK_ZERO) / WEEK_MS);
}

/** When a week starts (ms since 1970). */
export function weekStart(index: number): number {
  return WEEK_ZERO + index * WEEK_MS;
}

/** When a week ends: the next one's start. */
export function weekEnd(index: number): number {
  return weekStart(index + 1);
}

/** Can a result for `week` still be posted at `now`? This week, or last week just after it ended. */
export function weekOpen(week: number, now: number): boolean {
  const current = weekIndex(now);
  if (week === current) return true;
  return week === current - 1 && now - weekStart(current) < WEEK_GRACE_MS;
}

/** One week's result: the best finish, and the best lap in that race to break ties. */
export interface WeekResult {
  finish: number;
  field: number;
  /** Seconds, or 0 when no lap was timed. */
  bestLap: number;
}

/** True when `a` beats `b`: a better finish, then a faster lap. */
export function beats(a: WeekResult, b: WeekResult | null): boolean {
  if (!b) return true;
  if (a.finish !== b.finish) return a.finish < b.finish;
  const la = a.bestLap > 0 ? a.bestLap : Infinity;
  const lb = b.bestLap > 0 ? b.bestLap : Infinity;
  return la < lb;
}
