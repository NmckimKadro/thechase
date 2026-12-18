/**
 * Learn to drive in the 3D chase race: four short lessons that wait for you to
 * do each thing (Dec 16, the playtest critic: the tutorial only ever said "Hold
 * gas for the green", then "Tutorial done"). Pure: the screen feeds it what the
 * car is doing each tick and draws the tip it returns.
 */

/** The Learn to drive race: Rookie at Sunflower Speedway, a small field, you start at the back. */
export const TUTORIAL_RACE = {
  trackId: 'lone-pine',
  difficulty: 'rookie',
  fieldSize: 6,
  laps: 3,
  playerSlot: 5,
} as const;

export type LessonStep = 'gas' | 'steer' | 'brake' | 'draft' | 'go';

export const LESSON_STEPS: readonly LessonStep[] = ['gas', 'steer', 'brake', 'draft'];

export interface Lessons {
  step: LessonStep;
  /** Seconds the current lesson's action has been held. */
  held: number;
  /** Seconds on the current lesson. */
  time: number;
}

/** What the car is doing this tick. */
export interface LessonFeed {
  green: boolean;
  /** Metres a second. */
  speed: number;
  gas: number;
  brake: number;
  /** -1 to 1. */
  steer: number;
  /** 0 to 1. */
  draft: number;
}

export const LESSON = {
  /** Gas: held this long above `rolling` m/s. */
  gasHold: 1,
  rolling: 12,
  /** Steer: this much steering, held this long in all. */
  steerAt: 0.25,
  steerHold: 1.2,
  /** Brake: this much brake, held this long in all. */
  brakeAt: 0.3,
  brakeHold: 0.3,
  /** Draft: in the draft this long, or the lesson passes after `draftGive` seconds. */
  draftAt: 0.3,
  draftHold: 1,
  draftGive: 25,
  /** The last tip stays up this long. */
  goShow: 4,
} as const;

export function createLessons(): Lessons {
  return { step: 'gas', held: 0, time: 0 };
}

const next = (l: Lessons, step: LessonStep) => {
  l.step = step;
  l.held = 0;
  l.time = 0;
};

/** Advance the lessons by one tick of `dt` seconds. */
export function updateLessons(l: Lessons, f: LessonFeed, dt: number): void {
  if (!f.green) return;
  l.time += dt;
  switch (l.step) {
    case 'gas':
      if (f.gas > 0.5 && f.speed > LESSON.rolling) l.held += dt;
      if (l.held >= LESSON.gasHold) next(l, 'steer');
      break;
    case 'steer':
      if (Math.abs(f.steer) > LESSON.steerAt) l.held += dt;
      if (l.held >= LESSON.steerHold) next(l, 'brake');
      break;
    case 'brake':
      if (f.brake > LESSON.brakeAt) l.held += dt;
      if (l.held >= LESSON.brakeHold) next(l, 'draft');
      break;
    case 'draft':
      if (f.draft > LESSON.draftAt) l.held += dt;
      if (l.held >= LESSON.draftHold || l.time >= LESSON.draftGive) next(l, 'go');
      break;
    case 'go':
      break;
  }
}

export interface LessonTip {
  title: string;
  text: string;
  /** "Lesson 2 of 4", or empty once they're done. */
  count: string;
}

/** The tip to show, or null once the last one has had its time. */
export function lessonTip(l: Lessons, green: boolean): LessonTip | null {
  const n = LESSON_STEPS.indexOf(l.step);
  const count = n >= 0 ? `Lesson ${n + 1} of ${LESSON_STEPS.length}` : '';
  if (!green)
    return { title: 'Wait for the green', text: 'The car rolls on its own until then.', count };
  switch (l.step) {
    case 'gas':
      return {
        title: 'Hold Gas',
        text: 'The pad at the far right. Up arrow or W on a keyboard.',
        count,
      };
    case 'steer':
      return {
        title: 'Steer',
        text: 'Slide your left thumb left and right. Keep off the wall.',
        count,
      };
    case 'brake':
      return {
        title: 'Brake for the turn',
        text: 'Brake is beside Gas. Brake before the turn, then back to Gas.',
        count,
      };
    case 'draft':
      return { title: 'Draft', text: 'Tuck in behind a car. Its draft pulls you along.', count };
    case 'go':
      return l.time < LESSON.goShow
        ? { title: 'That is it', text: 'Race them to the flag.', count }
        : null;
  }
}
