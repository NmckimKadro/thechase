/**
 * The first-run tutorial: a short Rookie race where each tip moves on once the
 * player has done the thing it asks for. Pure (it only reads the race), so it
 * can be tested with the sim alone.
 */
import type { ControlScheme } from './controls';
import { inCorner, playerCar, type RaceState } from '../sim';

export type TutorialStep = 'gas' | 'brake' | 'lanes' | 'draft' | 'bump' | 'go';
/** In race order: the draft and the bump come early, while you're still behind cars. */
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  'gas',
  'brake',
  'draft',
  'bump',
  'lanes',
  'go',
];

/** The tutorial race: Rookie, a small field, you start at the back. */
export const TUTORIAL_RACE = {
  trackId: 'lone-pine',
  difficulty: 'rookie',
  fieldSize: 6,
  laps: 6,
  playerSlot: 5,
} as const;

/** A tip stays up at least this long before it can move on. */
const MIN_SECONDS = 1.5;
const DRAFT_SECONDS = 1;
const BUMP_SECONDS = 0.3;
/** The draft and bump need a car ahead; if there isn't one for this long, move on. */
const GIVE_UP_SECONDS = 25;

export interface Tutorial {
  index: number;
  /** Race clock when this tip came up. */
  since: number;
  lane: number;
  inCorner: boolean;
  /** Went loose in the corner the player is in (or just left). */
  loose: boolean;
  /** A short note after a miss, shown under the tip. */
  note: string;
  drafting: number;
  bumping: number;
  lastClock: number;
}

export function createTutorial(): Tutorial {
  return {
    index: 0,
    since: 0,
    lane: -1,
    inCorner: false,
    loose: false,
    note: '',
    drafting: 0,
    bumping: 0,
    lastClock: 0,
  };
}

export function currentStep(t: Tutorial): TutorialStep {
  return TUTORIAL_STEPS[Math.min(t.index, TUTORIAL_STEPS.length - 1)] ?? 'go';
}

function next(t: Tutorial, race: RaceState): void {
  t.index = Math.min(t.index + 1, TUTORIAL_STEPS.length - 1);
  t.since = race.clock;
  t.note = '';
  t.lane = playerCar(race).laneTarget;
  t.drafting = 0;
  t.bumping = 0;
}

/** Read the race after a frame's ticks and move the tutorial along. */
export function updateTutorial(t: Tutorial, race: RaceState): void {
  const P = playerCar(race);
  const dt = Math.max(0, race.clock - t.lastClock);
  t.lastClock = race.clock;
  const step = currentStep(t);
  if (step === 'go') return;
  if (t.lane < 0) t.lane = P.laneTarget;
  const ready = race.clock - t.since >= MIN_SECONDS;
  const corner = inCorner(race.track, P.s);
  if (corner && race.loose > 0) t.loose = true;
  const leftCorner = t.inCorner && !corner;
  t.inCorner = corner;

  switch (step) {
    case 'gas':
      if (race.phase === 'race' && race.push) next(t, race);
      break;
    case 'brake':
      if (leftCorner) {
        if (!t.loose && ready) next(t, race);
        else if (t.loose) t.note = 'Too fast. Brake a little earlier next time.';
      }
      break;
    case 'lanes':
      if (ready && P.laneTarget !== t.lane) next(t, race);
      break;
    case 'draft':
      if (P.drafting && race.phase === 'race') t.drafting += dt;
      if (ready && t.drafting >= DRAFT_SECONDS) next(t, race);
      else if (race.clock - t.since > GIVE_UP_SECONDS) next(t, race);
      break;
    case 'bump':
      if (race.player.bumping) t.bumping += dt;
      if (ready && t.bumping >= BUMP_SECONDS) next(t, race);
      else if (race.clock - t.since > GIVE_UP_SECONDS) next(t, race);
      break;
  }
  if (leftCorner) t.loose = false;
}

/** Which lesson this is, out of how many ("2 of 5"), or null once they're done. */
export function tutorialProgress(t: Tutorial): { step: number; of: number } | null {
  const of = TUTORIAL_STEPS.length - 1;
  return currentStep(t) === 'go' ? null : { step: Math.min(t.index, of - 1) + 1, of };
}

/** Callouts that would talk over a lesson; they wait until the lessons are done. */
export const QUIET_DURING_LESSONS: readonly string[] = ['moved-over', 'block', 'grudge', 'lap'];

/** The tip for the current step: a short title and one line of how. */
export function tutorialTip(
  t: Tutorial,
  controls: ControlScheme = 'classic',
): { title: string; body: string } {
  const brakeOnly = controls === 'brake';
  switch (currentStep(t)) {
    case 'gas':
      return brakeOnly
        ? {
            title: 'Launch',
            body: 'Hold Brake on the countdown and let go as the light goes green.',
          }
        : { title: 'Hold Gas', body: 'Press and hold Gas as the light goes green.' };
    case 'brake':
      return {
        title: 'Brake for the turn',
        body: brakeOnly
          ? 'Tap Brake to lift, hold it to brake. Get the speed bar under the white mark.'
          : 'Brake until the speed bar is under the white mark, then back to Gas.',
      };
    case 'lanes':
      return controls === 'classic'
        ? { title: 'Change lanes', body: 'Tap High to move up a lane, Low to come back down.' }
        : { title: 'Change lanes', body: 'Swipe right to move up a lane, left to come back down.' };
    case 'draft':
      return {
        title: 'Catch the draft',
        body: 'Tuck in right behind a car. The draft pulls you along.',
      };
    case 'bump':
      return {
        title: 'Bump them along',
        body: brakeOnly
          ? 'Stay on the bumper to push the car ahead. Not too hard.'
          : 'Stay on the bumper with Gas held to push the car ahead. Not too hard.',
      };
    case 'go':
      return {
        title: 'Go win it',
        body: "That's all of it. Pass them all before the checkered flag.",
      };
  }
}
