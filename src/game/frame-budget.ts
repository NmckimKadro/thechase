/**
 * Keeps the race at 60 fps on slower phones by trading sharpness for speed.
 * Pixels are what a phone's canvas pays for most, so when frames come late
 * for a couple of seconds the renderer draws at a lower pixel ratio. When the
 * frame's own work leaves lots of room for a while, it steps back up; each
 * time a level turns out too slow, the wait before trying again doubles, so it
 * settles instead of bouncing. Pure: feed it frame times, read `budgetScale`.
 */

/** Render pixel ratios, sharpest first. The top one is the renderer's cap. */
export const SCALES = [2, 1.5, 1.25, 1] as const;

export const BUDGET = {
  /** Average time between frames (ms) above which the scale steps down... */
  slowMs: 19,
  /** ...once it has been slow this long (s). */
  slowFor: 2,
  /** Average work per frame (ms: sim and drawing) below which it may step back up... */
  roomMs: 7,
  /** ...after this long (s) with room to spare, doubled after each step down. */
  fastFor: 12,
  /** Smoothing for the average: the share of each new frame. */
  blend: 0.08,
  /** Frames longer than this (tab switches, hitches) are ignored. */
  ignoreMs: 250,
} as const;

export interface FrameBudget {
  /** Index into SCALES. */
  level: number;
  /** Smoothed time between frames, ms. */
  avg: number;
  /** Smoothed work per frame, ms. */
  work: number;
  /** Seconds of room needed before stepping up. */
  wait: number;
  /** Seconds the average has been over or under budget. */
  slow: number;
  fast: number;
}

export function createBudget(): FrameBudget {
  return { level: 0, avg: 1000 / 60, work: 0, wait: BUDGET.fastFor, slow: 0, fast: 0 };
}

export function budgetScale(b: FrameBudget): number {
  return SCALES[b.level] ?? 1;
}

/**
 * Add one frame: `ms` since the last frame, and `workMs` this frame spent on
 * the sim and drawing. Returns true when the scale changed.
 */
export function addFrame(b: FrameBudget, ms: number, workMs: number): boolean {
  if (!(ms > 0) || ms > BUDGET.ignoreMs) return false;
  b.avg += (ms - b.avg) * BUDGET.blend;
  b.work += (workMs - b.work) * BUDGET.blend;
  const s = ms / 1000;
  b.slow = b.avg > BUDGET.slowMs ? b.slow + s : 0;
  b.fast = b.avg <= BUDGET.slowMs && b.work < BUDGET.roomMs ? b.fast + s : 0;
  if (b.slow >= BUDGET.slowFor && b.level < SCALES.length - 1) {
    b.level++;
    b.wait *= 2;
    b.slow = 0;
    b.fast = 0;
    return true;
  }
  if (b.fast >= b.wait && b.level > 0) {
    b.level--;
    b.slow = 0;
    b.fast = 0;
    return true;
  }
  return false;
}
