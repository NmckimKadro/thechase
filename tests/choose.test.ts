import { describe, expect, it } from 'vitest';
import { createRace, drainEvents, playerCar, shiftLane, step } from '../src/sim';
import { COUNTDOWN_SECONDS, SIM_HZ } from '../src/sim/tuning';

const make = () =>
  createRace({ seed: 7, difficulty: 'pro', fieldSize: 20, laps: 5, playerSlot: 12 });

describe('choosing inside or outside', () => {
  it('swaps you with the car alongside', () => {
    const race = make();
    const p = playerCar(race);
    expect(p.lane).toBe(0);
    const partner = race.cars[13];
    if (!partner) throw new Error('no partner');
    expect(partner.lane).toBe(1);
    shiftLane(race, 1);
    expect(p.lane).toBe(1);
    expect(partner.lane).toBe(0);
    expect(partner.s).toBe(p.s);
    expect(drainEvents(race)).toContainEqual({ type: 'choose', lane: 1, locked: false });
    shiftLane(race, -1);
    expect(p.lane).toBe(0);
    expect(partner.lane).toBe(1);
  });

  it('locks a second before green', () => {
    const race = make();
    for (let i = 0; i < (COUNTDOWN_SECONDS - 0.5) * SIM_HZ; i++) step(race);
    drainEvents(race);
    shiftLane(race, 1);
    expect(playerCar(race).lane).toBe(0);
    expect(drainEvents(race)).toContainEqual({ type: 'choose', lane: 0, locked: true });
  });

  it('does nothing when you pick the line you are already on', () => {
    const race = make();
    shiftLane(race, -1);
    expect(drainEvents(race)).toEqual([]);
  });
});
