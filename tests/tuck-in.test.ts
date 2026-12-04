import { describe, expect, it } from 'vitest';
import { createRace, playerCar, setPush, shiftLane, step, tuning } from '../src/sim';

describe('tuck in on a lane change', () => {
  it('a merge just behind a car eases back over several ticks, with no pop', () => {
    const race = createRace({
      seed: 3,
      difficulty: 'rookie',
      fieldSize: 2,
      laps: 3,
      playerSlot: 0,
    });
    while (race.phase !== 'race') step(race);
    const P = playerCar(race);
    const other = race.cars.find((c) => !c.isPlayer);
    if (!other) throw new Error('no AI car');
    // AI car one lane up, 10 units ahead: inside a bumper length, outside door to door.
    other.lane = other.laneTarget = 1;
    other.preferredLane = 1;
    other.cooldown = 99;
    P.lane = P.laneTarget = 0;
    other.s = P.s + 10;
    other.v = P.v = 80;
    setPush(race, false);
    shiftLane(race, 1);
    expect(P.laneTarget).toBe(1);

    let worst = 0;
    for (let i = 0; i < 60; i++) {
      const before = P.s;
      step(race);
      const moved = P.s - before;
      const expected = P.v * tuning.SIM_DT;
      worst = Math.max(worst, expected - moved);
    }
    // Never pulled back more than the one-tick limit, and it ends up tucked in behind.
    expect(worst).toBeLessThanOrEqual(tuning.TUCK_IN_INSTANT + 0.01);
    expect(other.s - P.s).toBeGreaterThanOrEqual(tuning.BUMPER_GAP - 0.01);
  });
});
