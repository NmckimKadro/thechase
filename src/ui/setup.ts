/**
 * Car setup words (Nolan, Dec 9): the five steps, the grip each part of the
 * track gets with a pick and a crew chief (`setupGripAt` in the race), what the
 * field runs, and the chief's word on the pick from your starting spot. Pure,
 * so it can be tested.
 */
import {
  chiefQuality,
  setupMatters,
  SETUP_STEPS_EACH_WAY,
  type Difficulty,
  type Track,
} from '../sim';
import { setupGripAt } from '../chase/sim';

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

/** Where on the track a setup's grip is read, top first (as it sits on the screen). */
const LINES: readonly { name: string; up: number }[] = [
  { name: 'Top', up: 1 },
  { name: 'Middle', up: 0 },
  { name: 'Bottom', up: -1 },
];

/** Which way the quick line leans: up by the wall (1) on a wall-groove track, else the bottom (-1). */
export function grooveSide(track: Track): -1 | 1 {
  return track.wallGroove ? 1 : -1;
}

/** The front and back thirds of the grid, for the chief's advice. */
const FRONT = 1 / 3;
const BACK = 1 / 3;

export function setupLabel(step: number): string {
  return SETUP_STEPS.find((s) => s.step === step)?.label ?? 'Balanced';
}

/** One step later or earlier, held to the ends. */
export function stepSetup(step: number, dir: 1 | -1): number {
  return Math.max(-SETUP_STEPS_EACH_WAY, Math.min(SETUP_STEPS_EACH_WAY, step + dir));
}

export interface LaneBar {
  lane: string;
  /** Grip change, in percent (+1.2 is 1.2% more). */
  pct: number;
  /** "+1.2%", "-4.0%" or "Even". */
  text: string;
  /** Where the quick line runs (left out on Legend, where you find it yourself). */
  groove: boolean;
}

export function pctText(pct: number): string {
  const r = Math.round(pct * 10) / 10;
  if (r === 0) return 'Even';
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}%`;
}

/** Grip at the top, middle and bottom of the track with a setup, top first. */
export function laneBars(
  track: Track,
  step: number,
  chiefStars: number,
  difficulty: Difficulty,
): LaneBar[] {
  const quality = chiefQuality(chiefStars);
  const side = grooveSide(track);
  return LINES.map(({ name, up }) => {
    const pct = (setupGripAt(step, quality, up) - 1) * 100;
    return {
      lane: name,
      pct,
      text: pctText(pct),
      groove: difficulty !== 'legend' && up === side,
    };
  });
}

/** What the field sets up for. */
export function packLine(track: Track, difficulty: Difficulty = 'pro'): string {
  if (track.road) return 'No setups on a road course: it comes down to braking and the line.';
  if (!setupMatters(track)) return 'No setups here: it all comes down to the draft.';
  if (difficulty === 'legend')
    return 'Every crew picks its own setup, and each car runs the lane it was built for.';
  return `Every crew picks its own setup. The quick line is ${grooveSide(track) > 0 ? 'up by the wall' : 'at the bottom'}, so cars built for it are hard to pass there.`;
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
  if (at < FRONT) return side * 2;
  if (at >= 1 - BACK) return -side;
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
  if (q >= 0.8)
    return 'The side you set up for gets more grip. The other side loses only a little.';
  if (q >= 0.4) return 'The side you set up for gets more grip. The other side loses some.';
  return 'The side you set up for gets a little more grip. The other side loses more.';
}

/** Where the quick line is, in a word or two; Legend: find it yourself. */
export function grooveWord(track: Track, difficulty: Difficulty): string {
  if (track.road) return 'One racing line';
  if (!setupMatters(track)) return 'None, all draft';
  if (difficulty === 'legend') return 'Find it yourself';
  return grooveSide(track) > 0 ? 'Top, by the wall' : 'Bottom';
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
