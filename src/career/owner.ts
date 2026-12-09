/**
 * Team owner goals (Nolan, 2026-12-09), like a Retro Bowl owner's
 * expectations: each season the team you drive for sets a points finish to
 * reach, harder for a better team. Miss it two seasons running with the same
 * team and they let you go: your team won't re-sign you (even mid-contract),
 * and you sign with another team that wants you.
 *
 * Pure: the career calls `ownerGoal` when a season starts and `ownerVerdict`
 * when it ends.
 */

export const OWNER = {
  /**
   * Share of the field the goal asks you to beat, from a 1-star team to a
   * 5-star one: a 1-star team asks for the top 85%, a 5-star team the top 15%.
   */
  share: [0.85, 0.15] as const,
  /** Goals are round numbers: "Top 15 in points". */
  marks: [3, 5, 10, 15, 20, 25, 30, 35] as const,
  /** Missed seasons in a row with one team before it lets you go. */
  strikes: 2,
} as const;

/** The owner's goal for the season and how many seasons running it was missed. */
export interface OwnerState {
  /** Finish this high in points or better. */
  goal: number;
  /** Seasons in a row this team's goal was missed, before this one. */
  misses: number;
}

/** The points finish a team of `teamStars` (1 to 5) asks for in a field of `fieldSize`. */
export function ownerGoal(fieldSize: number, teamStars: number): number {
  const [lo, hi] = OWNER.share;
  const t = Math.max(0, Math.min(1, (teamStars - 1) / 4));
  const raw = fieldSize * (lo + (hi - lo) * t);
  const marks = OWNER.marks.filter((m) => m < fieldSize);
  let best: number = marks[0] ?? Math.max(1, fieldSize - 1);
  for (const m of marks) {
    // Nearest round number; a tie goes to the easier one.
    if (Math.abs(m - raw) <= Math.abs(best - raw)) best = m;
  }
  return best;
}

/** How the season went against the goal. */
export interface OwnerVerdict {
  goal: number;
  /** Your points finish (0 before any race). */
  position: number;
  met: boolean;
  /** Seasons in a row missed, counting this one (0 when met). */
  misses: number;
  /** Missed `OWNER.strikes` seasons running: the team lets you go. */
  letGo: boolean;
}

export function ownerVerdict(owner: OwnerState, position: number): OwnerVerdict {
  const met = position > 0 && position <= owner.goal;
  const misses = met ? 0 : owner.misses + 1;
  return { goal: owner.goal, position, met, misses, letGo: misses >= OWNER.strikes };
}

/** "Top 15 in points". */
export function goalWords(goal: number): string {
  return goal <= 1 ? 'Win the title' : `Top ${goal} in points`;
}

/**
 * The owner's line while the season runs: the goal, where you stand, and a
 * warning when the last season was a miss. `position` is 0 before round 1.
 */
export function ownerLine(owner: OwnerState, position: number, over = false): string {
  const goal = `${goalWords(owner.goal)}.`;
  if (over) {
    const v = ownerVerdict(owner, position);
    if (v.met) return `${goal} You finished ${ordinal(position)}: goal met.`;
    if (v.letGo)
      return `${goal} You finished ${ordinal(position)}, a second miss in a row. They let you go.`;
    return `${goal} You finished ${ordinal(position)}: goal missed. Miss it again and you’re out.`;
  }
  const where =
    position > 0
      ? position <= owner.goal
        ? ` You’re ${ordinal(position)}, on track.`
        : ` You’re ${ordinal(position)}, behind it.`
      : '';
  const warn = owner.misses > 0 ? ' You missed it last season: miss again and you’re out.' : '';
  return `${goal}${where}${warn}`;
}

/** True when a miss this season would get you let go. */
export function onLastChance(owner: OwnerState): boolean {
  return owner.misses + 1 >= OWNER.strikes;
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

/** The Front office's owner box: the goal big, then where you stand and any warning. */
export function ownerBox(
  owner: OwnerState,
  position: number,
  over = false,
): { goal: string; status: string; warn: string | null } {
  const goal = owner.goal <= 1 ? 'Title' : `Top ${owner.goal}`;
  const status =
    position > 0 ? `${over ? 'You were' : 'You’re'} ${ordinal(position)}` : 'in points';
  if (over) {
    const v = ownerVerdict(owner, position);
    return { goal, status, warn: v.met ? null : v.letGo ? 'They let you go' : 'Last chance' };
  }
  return { goal, status, warn: owner.misses > 0 ? 'Last chance' : null };
}
