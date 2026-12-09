import { describe, expect, it } from 'vitest';
import { SAND_COAST, SUNFLOWER } from '../src/data/tracks';
import { createRace, draftStrength, playerCar, shiftLane, step } from '../src/sim/race';
import { DRAFT, SUPER } from '../src/sim/tuning';

/** The draft and momentum from Nolan's Draftmaster clip (Dec 9). */
describe('draft that fades with distance', () => {
  const race = (track: typeof SUNFLOWER) =>
    createRace({ seed: 1, difficulty: 'pro', fieldSize: 4, laps: 5, playerSlot: 3, track });

  it('is full up close, fades, and is gone past its reach', () => {
    const r = race(SUNFLOWER);
    expect(draftStrength(r, DRAFT.full - 5)).toBe(1);
    const mid = draftStrength(r, (DRAFT.full + DRAFT.reach) / 2);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.6);
    expect(draftStrength(r, DRAFT.reach + 1)).toBe(0);
  });

  it('reaches further on a superspeedway', () => {
    const r = race(SAND_COAST);
    expect(draftStrength(r, DRAFT.reach + 5)).toBeGreaterThan(0.4);
    expect(draftStrength(r, DRAFT.superReach + 1)).toBe(0);
  });
});

describe('superspeedway momentum and lane changes', () => {
  function green() {
    const r = createRace({
      seed: 2,
      difficulty: 'pro',
      fieldSize: 2,
      laps: 20,
      playerSlot: 1,
      track: SAND_COAST,
    });
    while (r.phase === 'countdown') step(r);
    return r;
  }

  it('a lane change takes most of a second', () => {
    const r = green();
    for (let i = 0; i < 120; i++) step(r);
    const P = playerCar(r);
    // Away from the other car so the lane is clear.
    for (const c of r.cars) if (!c.isPlayer) c.s = P.s + 400;
    const from = P.lane;
    const dir = from > 0 ? -1 : 1;
    shiftLane(r, dir);
    for (let i = 0; i < 30; i++) step(r);
    expect(Math.abs(P.lane - from)).toBeLessThan(1);
    for (let i = 0; i < 30; i++) step(r);
    expect(Math.abs(P.lane - from)).toBeCloseTo(1, 5);
    expect(1 / SUPER.laneChangeRate).toBeGreaterThan(0.6);
  });

  it('speed builds slowly near top speed', () => {
    const r = green();
    for (let i = 0; i < 240; i++) step(r);
    const P = playerCar(r);
    for (const c of r.cars) if (!c.isPlayer) c.s = P.s + 2000;
    // Knock the car down a little: it takes well over a second to get it back.
    const v = P.v;
    P.v = v * 0.95;
    for (let i = 0; i < 30; i++) step(r);
    expect(P.v).toBeLessThan(v * 0.99);
  });
});
