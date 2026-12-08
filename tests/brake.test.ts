import { describe, expect, it } from 'vitest';
import {
  brakeDecel,
  createRace,
  drainEvents,
  playerCar,
  setBrake,
  setPush,
  step,
} from '../src/sim';
import { BASE_SPEED, PLAYER, SIM_DT } from '../src/sim/tuning';

/** Speed lost from flat out on a straight with Brake held for `ticks` ticks, then let go. */
function speedLost(ticks: number): number {
  const race = createRace({ seed: 3, difficulty: 'pro', fieldSize: 1, laps: 5, playerSlot: 0 });
  while (race.phase === 'countdown') step(race);
  drainEvents(race);
  race.launched = true;
  const P = playerCar(race);
  P.s = race.track.startLine + 5; // the front straight
  P.v = BASE_SPEED * PLAYER.push;
  const start = P.v;
  setBrake(race, true);
  for (let i = 0; i < ticks; i++) step(race);
  setBrake(race, false);
  return start - P.v;
}

describe('the brake builds up', () => {
  it('lifts first, then ramps to a full brake', () => {
    expect(brakeDecel(0)).toBe(PLAYER.liftDecel);
    expect(brakeDecel(PLAYER.liftSeconds)).toBe(PLAYER.liftDecel);
    expect(brakeDecel(PLAYER.liftSeconds + PLAYER.rampSeconds / 2)).toBeCloseTo(
      (PLAYER.liftDecel + PLAYER.brakeDecel) / 2,
    );
    expect(brakeDecel(5)).toBe(PLAYER.brakeDecel);
    // In the draft a lift costs half as much.
    expect(brakeDecel(0, true)).toBe(PLAYER.liftDecel * PLAYER.draftLift);
  });

  it('a tap scrubs a little, a hold brakes hard', () => {
    const tap = speedLost(Math.round(0.15 / SIM_DT));
    const hold = speedLost(Math.round(0.8 / SIM_DT));
    expect(tap).toBeGreaterThan(0.5);
    expect(tap).toBeLessThan(2.5);
    expect(hold).toBeGreaterThan(tap * 6);
  });

  it('starts over each time Brake is pressed', () => {
    const race = createRace({ seed: 3, difficulty: 'pro', fieldSize: 1, laps: 5, playerSlot: 0 });
    while (race.phase === 'countdown') step(race);
    setBrake(race, true);
    for (let i = 0; i < 30; i++) step(race);
    expect(race.brakeTime).toBeCloseTo(30 * SIM_DT);
    setBrake(race, false);
    step(race);
    expect(race.brakeTime).toBe(0);
  });
});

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
