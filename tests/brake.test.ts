import { describe, expect, it } from 'vitest';
import { createRace, drainEvents, playerCar, setBrake, setPush, step } from '../src/sim';
import { BASE_SPEED, PLAYER } from '../src/sim/tuning';

describe('brake', () => {
  it('slows the car and beats Push, so you can drop back out of a box', () => {
    const race = createRace({ seed: 4, difficulty: 'pro', fieldSize: 10, laps: 5, playerSlot: 6 });
    while (race.phase === 'countdown') step(race);
    drainEvents(race);
    const P = playerCar(race);
    setPush(race, true);
    for (let f = 0; f < 120; f++) step(race);
    setBrake(race, true);
    for (let f = 0; f < 120; f++) step(race);
    expect(P.v).toBeCloseTo(BASE_SPEED * PLAYER.brake, 0);
    setBrake(race, false);
    for (let f = 0; f < 120; f++) step(race);
    expect(P.v).toBeGreaterThan(BASE_SPEED * PLAYER.brake + 5);
  });

  it('does nothing during the countdown', () => {
    const race = createRace({ seed: 4, difficulty: 'pro', fieldSize: 10, laps: 5, playerSlot: 6 });
    const before = createRace({
      seed: 4,
      difficulty: 'pro',
      fieldSize: 10,
      laps: 5,
      playerSlot: 6,
    });
    setBrake(race, true);
    for (let f = 0; f < 60; f++) {
      step(race);
      step(before);
    }
    expect(playerCar(race).s).toBe(playerCar(before).s);
  });
});
