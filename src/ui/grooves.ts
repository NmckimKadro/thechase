/**
 * The spotter's word on the groove at the green (Nolan, Dec 8): where the fast
 * lane is at this track. Rookie and Pro only; on Legend you find it yourself.
 * Pure, so it can be tested.
 */
import type { Difficulty, Track } from '../sim';

/** Tracks whose ends differ: the hint names each end. */
const BY_END: Record<string, string> = {
  'queen-city': "Top's working in 1 and 2, bottom in 3 and 4.",
  'red-mesa': 'Bottom in 1 and 2, top in 3 and 4.',
  'tri-peaks': 'Bottom in turn 1, middle in 2, bottom in 3.',
  'the-handle': 'Up on the cushion in 1 and 2, bottom in 3 and 4.',
  'granite-falls': 'Bottom in 1 and 2, middle in 3 and 4.',
};

export function grooveTip(track: Track, difficulty: Difficulty): string | null {
  if (difficulty === 'legend') return null;
  const turns = turnTip(track);
  // The straightaway groove (the wall) and the swoop down to the turns.
  if (!track.straightGroove) return turns;
  const wall = 'Run the wall down the straights and swoop down for the turns.';
  return turns ? `${turns} ${wall}` : wall;
}

function turnTip(track: Track): string | null {
  if (!track.grooves) return null;
  const turns = track.grooves.filter((g): g is readonly number[] => !!g);
  if (turns.length === 0) return null;
  const key = (g: readonly number[]) => g.join('+');
  const first = turns[0];
  if (!first) return null;
  if (turns.some((g) => key(g) !== key(first))) return BY_END[track.id] ?? null;
  const top = track.lanes - 1;
  if (first.length > 1) {
    return first.includes(top)
      ? 'Bottom and top both work. Stay out of the middle.'
      : 'The bottom two lanes are the groove.';
  }
  const lane = first[0];
  if (lane === 0) return "Bottom's the groove here.";
  if (lane === top) return "Top's the groove, right up by the wall.";
  return "The middle lane's the groove.";
}
