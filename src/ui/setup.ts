/**
 * Car setup words (Nolan, Dec 9): the five steps, the turn speed each lane
 * gets with a pick and a crew chief, what the pack runs, and the chief's word
 * on the pick from your starting spot. Pure, so it can be tested.
 */
import {
  chiefQuality,
  grooveSide,
  setupFactor,
  setupMatters,
  tuning,
  type Difficulty,
  type Track,
} from '../sim';

const { SETUP } = tuning;

export interface SetupStep {
  step: number;
  label: string;
  /** A word under the label, or ''. */
  note: string;
}

/** The five steps, low to high. */
export const SETUP_STEPS: readonly SetupStep[] = [
  { step: -2, label: 'More low', note: '' },
  { step: -1, label: 'Low', note: '' },
  { step: 0, label: 'Balanced', note: '' },
  { step: 1, label: 'High', note: '' },
  { step: 2, label: 'More high', note: '' },
];

export function setupLabel(step: number): string {
  return SETUP_STEPS.find((s) => s.step === step)?.label ?? 'Balanced';
}

/** One step later or earlier, held to the ends. */
export function stepSetup(step: number, dir: 1 | -1): number {
  return Math.max(-SETUP.steps, Math.min(SETUP.steps, step + dir));
}

export interface LaneBar {
  lane: string;
  /** Turn speed change, in percent (+1.2 is 1.2% quicker). */
  pct: number;
  /** "+1.2%", "-4.0%" or "0". */
  text: string;
  /** A groove lane (left out on Legend, where you find the groove yourself). */
  groove: boolean;
}

const LANE_NAMES: Record<number, readonly string[]> = {
  3: ['Bottom', 'Middle', 'Top'],
  4: ['Bottom', 'Second', 'Third', 'Top'],
};

/** Every lane where some turn's groove is. */
function grooveLanes(track: Track): Set<number> {
  const out = new Set<number>();
  for (const g of track.grooves ?? []) for (const l of g ?? []) out.add(l);
  return out;
}

export function pctText(pct: number): string {
  const r = Math.round(pct * 10) / 10;
  if (r === 0) return 'Even';
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}%`;
}

/** Turn speed by lane with a setup, top lane first (as it sits on the screen). */
export function laneBars(
  track: Track,
  step: number,
  chiefStars: number,
  difficulty: Difficulty,
): LaneBar[] {
  const names = LANE_NAMES[track.lanes] ?? LANE_NAMES[3] ?? [];
  const grooves = difficulty === 'legend' ? new Set<number>() : grooveLanes(track);
  const quality = chiefQuality(chiefStars);
  const out: LaneBar[] = [];
  for (let lane = track.lanes - 1; lane >= 0; lane--) {
    const pct = (setupFactor(track.lanes, lane, { step, quality }) - 1) * 100;
    out.push({
      lane: names[lane] ?? `Lane ${lane + 1}`,
      pct,
      text: pctText(pct),
      groove: grooves.has(lane),
    });
  }
  return out;
}

const SIDE_WORDS: Record<-1 | 0 | 1, string> = {
  [-1]: 'low',
  0: 'balanced',
  1: 'high',
};

/** What most of the field sets up for: "Most cars set up high." */
export function packLine(track: Track, difficulty: Difficulty = 'pro'): string {
  if (track.road) return 'No setups on a road course: it comes down to braking and the line.';
  if (!setupMatters(track)) return 'No setups here: it all comes down to the draft.';
  // On Legend the groove is yours to find, so the pack doesn't give it away.
  if (difficulty === 'legend')
    return 'The cars starting up front set up for the fast lane. Half the cars at the back try the other side.';
  const side = grooveSide(track);
  if (side === 0) return 'Most cars run balanced: the groove is in the middle, or anywhere.';
  const word = SIDE_WORDS[side];
  return `The cars starting up front set up ${word}, for the fast lane. Half the cars at the back try ${side > 0 ? 'low' : 'high'}.`;
}

/**
 * The step the chief would pick from this starting spot (Nolan, Dec 9):
 * leading, lean into the groove; mid-pack, toward it; from the back, the
 * other way, for a lane of your own to work the draft in.
 */
export function suggestedStep(track: Track, gridSpot: number, fieldSize: number): number {
  if (!setupMatters(track)) return 0;
  const side = grooveSide(track);
  const at = (gridSpot - 1) / Math.max(1, fieldSize);
  if (at < SETUP.aiFront) return side * 2;
  if (at >= 1 - SETUP.aiBack) return side === 0 ? -1 : -side;
  return side;
}

/** The chief's word on the pick. `chiefName` is the first name. */
export function setupAdvice(
  track: Track,
  gridSpot: number,
  fieldSize: number,
  step: number,
  chiefStars: number,
  chiefName: string,
): string {
  if (!setupMatters(track))
    return `${chiefName}: "Nothing to set up here. Find a line and stay in it."`;
  const q = chiefQuality(chiefStars);
  const want = suggestedStep(track, gridSpot, fieldSize);
  const bars = laneBars(track, step, chiefStars, 'pro');
  const worst = Math.min(...bars.map((b) => b.pct));
  const from =
    gridSpot <= fieldSize / 3
      ? 'up front'
      : gridSpot > (fieldSize * 2) / 3
        ? 'from the back'
        : 'mid-pack';
  const pick = setupLabel(want);
  if (step === 0 && want === 0)
    return `${chiefName}: "Balanced is right ${from}. Race whoever's in front of you."`;
  if (worst <= -2) {
    return `${chiefName}: "I'm not sure I can make it work that far. It'll be a handful in the ${bars.find((b) => b.pct === worst)?.lane.toLowerCase()} lane."`;
  }
  if (step === want) {
    return q >= 0.7
      ? `${chiefName}: "${pick} is the call ${from}. I'll keep the rest of the track good too."`
      : `${chiefName}: "${pick} is the call ${from}."`;
  }
  return `${chiefName}: "Starting ${from}, I'd go ${pick}."`;
}

/** What a chief's stars do to a setup, in a line. */
export function chiefSetupLine(chiefStars: number): string {
  const q = chiefQuality(chiefStars);
  if (q >= 0.8) return 'The lanes you set up for get quicker. The others stay as fast as before.';
  if (q >= 0.4)
    return 'The lanes you set up for get quicker. The lanes on the other side get a little slower.';
  return 'The lanes you set up for get a little quicker. The lanes on the other side get slower.';
}

/** Where the groove is, in a word or two ("Top", "Changes by turn"); Legend: find it yourself. */
export function grooveWord(track: Track, difficulty: Difficulty): string {
  if (track.road) return 'One racing line';
  if (!setupMatters(track)) return 'None, all draft';
  if (difficulty === 'legend') return 'Find it yourself';
  const turns = (track.grooves ?? []).filter((g): g is readonly number[] => !!g && g.length > 0);
  if (turns.length === 0) return 'Anywhere';
  const key = (g: readonly number[]) => g.join('+');
  const first = turns[0] ?? [];
  if (turns.some((g) => key(g) !== key(first))) return 'Changes by turn';
  const names = LANE_NAMES[track.lanes] ?? LANE_NAMES[3] ?? [];
  return first.map((l) => names[l] ?? '').join(' and ');
}

const KIND_PLURAL: Record<Track['kind'], string> = {
  short: 'short tracks',
  intermediate: 'intermediates',
  superspeedway: 'superspeedways',
};

/** The team's word at this kind of track, or null when it's even. */
export function teamLine(
  teamName: string,
  strength: number,
  kind: Track['kind'],
  perLevel: number,
): string | null {
  if (strength === 0) return null;
  const pct = pctText(strength * perLevel * 100);
  return strength > 0
    ? `Your team runs well at ${KIND_PLURAL[kind]}: ${pct}.`
    : `Your team struggles at ${KIND_PLURAL[kind]}: ${pct}.`;
}

/** The chief's specialty at this track, or null. */
export function specialtyLine(
  specialty: string,
  kind: Track['kind'],
  speed: number,
): string | null {
  if (specialty !== kind) return null;
  return `Their kind of track: ${pctText(speed * 100)} speed.`;
}
