/** Words for the Skill profile after a race: the results note and the lap record banner. */
import type { SkillChange } from '../skill/skill';
import { RATING_LABELS } from './hub';

export interface RecordBanner {
  title: string;
  line: string;
  time: string;
}

/** "Skill 72 (+2)." after a race; "Skill 64. First race rated." the first time. */
export function skillNote(change: SkillChange): string {
  const { overallBefore: was, overallAfter: now } = change;
  if (now <= 0) return '';
  if (was <= 0) return `Skill ${now}. Your first rated race.`;
  const d = now - was;
  return d === 0 ? `Skill ${now}.` : `Skill ${now} (${d > 0 ? '+' : '−'}${Math.abs(d)}).`;
}

/** The areas that moved, for the career results: "Short tracks +3". */
export function skillMoves(change: SkillChange): string[] {
  return Object.entries(change.moves).map(
    ([k, d]) =>
      `${RATING_LABELS[k as keyof typeof RATING_LABELS]} ${d > 0 ? '+' : '−'}${Math.abs(d)}`,
  );
}

/** A banner for a new personal best lap at this track and series, or null. */
export function bestBanner(change: SkillChange, trackName: string): RecordBanner | null {
  const nb = change.newBest;
  // The first lap at a track sets the mark quietly; beating it gets the banner.
  if (!nb || nb.old <= 0) return null;
  return {
    title: 'New personal best',
    line: `${trackName}. ${(nb.old - nb.time).toFixed(2)} faster than your old best.`,
    time: nb.time.toFixed(2),
  };
}
