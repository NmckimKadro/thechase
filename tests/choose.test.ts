import { describe, expect, it } from 'vitest';
import { createRace, drainEvents, playerCar, shiftLane } from '../src/sim';

describe('lining up for the start', () => {
  it('odd spots start inside, even spots outside, and the lane buttons do nothing', () => {
    const race = createRace({ seed: 7, difficulty: 'pro', fieldSize: 20, laps: 5, playerSlot: 12 });
    race.cars.forEach((c, i) => expect(c.lane).toBe(i % 2));
    const p = playerCar(race);
    shiftLane(race, 1);
    expect(p.lane).toBe(0);
    expect(p.laneTarget).toBe(0);
    expect(drainEvents(race)).toEqual([]);
  });
});
