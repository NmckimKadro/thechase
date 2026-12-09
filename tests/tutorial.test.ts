import { describe, expect, it } from 'vitest';
import {
  cornerLimit,
  createRace,
  distanceToCorner,
  playerCar,
  setBrake,
  setPush,
  shiftLane,
  step,
} from '../src/sim';
import { trackById } from '../src/data/tracks';
import {
  createTutorial,
  currentStep,
  TUTORIAL_RACE,
  tutorialTip,
  updateTutorial,
} from '../src/ui/tutorial';

const setup = {
  seed: 2026,
  difficulty: TUTORIAL_RACE.difficulty,
  fieldSize: TUTORIAL_RACE.fieldSize,
  laps: TUTORIAL_RACE.laps,
  playerSlot: TUTORIAL_RACE.playerSlot,
  track: trackById(TUTORIAL_RACE.trackId),
};

describe('first-run tutorial', () => {
  it('a driver who does each thing gets through every tip', () => {
    // Holds Gas, brakes for each turn, stays in line behind traffic (so it
    // drafts and bumps), and changes lanes once when the tip asks.
    const race = createRace(setup);
    const P = playerCar(race);
    const t = createTutorial();
    const seen: string[] = [];
    let tries = 0;
    while (race.phase !== 'finished' && race.clock < 200) {
      if (race.clock > 2.7) {
        const toCorner = distanceToCorner(race.track, P.s);
        const limit = cornerLimit(race, P);
        const brakeNow = toCorner > 0 && P.v > limit + 1 && toCorner < (P.v - limit) * 3 + 8;
        setBrake(race, brakeNow);
        setPush(race, !brakeNow);
      }
      if (currentStep(t) === 'lanes' && race.clock - t.since > 2 + tries * 0.5) {
        shiftLane(race, P.laneTarget > 0 ? -1 : 1);
        tries++;
      }
      step(race);
      race.events = [];
      updateTutorial(t, race);
      const s = currentStep(t);
      if (seen[seen.length - 1] !== s) seen.push(s);
    }
    expect(seen).toEqual(['gas', 'lanes', 'brake', 'draft', 'bump', 'go']);
  });

  it('waits on Gas until the green, and a loose corner does not count as braking', () => {
    const race = createRace(setup);
    const t = createTutorial();
    for (let i = 0; i < 60 * 4; i++) {
      step(race);
      updateTutorial(t, race);
    }
    expect(currentStep(t)).toBe('gas'); // never pressed
    setPush(race, true);
    step(race);
    updateTutorial(t, race);
    expect(currentStep(t)).toBe('lanes');
    // Change lanes to move on to the turn.
    for (let i = 0; i < 60 * 2; i++) {
      step(race);
      updateTutorial(t, race);
    }
    shiftLane(race, playerCar(race).laneTarget > 0 ? -1 : 1);
    step(race);
    updateTutorial(t, race);
    expect(currentStep(t)).toBe('brake');
    // Flat out into turn 1 without braking: loose, so the tip stays.
    const P = playerCar(race);
    while (race.loose === 0 && race.phase === 'race') {
      step(race);
      updateTutorial(t, race);
    }
    for (let i = 0; i < 60 * 6; i++) {
      step(race);
      updateTutorial(t, race);
    }
    expect(P.s).toBeGreaterThan(race.track.startLine);
    expect(currentStep(t)).toBe('brake');
    expect(t.note).not.toBe('');
  });

  it('every tip has plain text', () => {
    const t = createTutorial();
    for (let i = 0; i < 6; i++) {
      t.index = i;
      const tip = tutorialTip(t);
      expect(tip.title.length).toBeGreaterThan(3);
      expect(tip.body.length).toBeGreaterThan(10);
    }
  });
});
