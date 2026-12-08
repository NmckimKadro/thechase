import { describe, expect, it } from 'vitest';
import {
  cornerLimit,
  createRace,
  distanceToCorner,
  drainEvents,
  inCorner,
  playerCar,
  setBrake,
  setPush,
  step,
  type RaceEvent,
  type RaceState,
} from '../src/sim';
import { BASE_SPEED, PLAYER } from '../src/sim/tuning';

/** A green-flag race with only the player, parked `before` units before turn 1. */
function approach(before: number, lane = 0, difficulty: 'rookie' | 'pro' = 'pro'): RaceState {
  const race = createRace({ seed: 1, difficulty, fieldSize: 1, laps: 5, playerSlot: 0 });
  while (race.phase === 'countdown') step(race);
  drainEvents(race);
  race.launched = true; // no launch boost: these tests start mid-race
  const P = playerCar(race);
  P.lane = P.laneTarget = lane;
  P.s += distanceToCorner(race.track, P.s) - before;
  P.v = BASE_SPEED * PLAYER.push;
  return race;
}

function race0Lanes(): number {
  return approach(50).track.lanes;
}

function runThroughTurn(race: RaceState, brakeAt: number | null): RaceEvent[] {
  const P = playerCar(race);
  const events: RaceEvent[] = [];
  setPush(race, true);
  for (let f = 0; f < 240; f++) {
    const braking =
      brakeAt !== null && !inCorner(race.track, P.s) && distanceToCorner(race.track, P.s) < brakeAt;
    setBrake(race, braking && P.v > cornerLimit(race, P));
    step(race);
    events.push(...drainEvents(race));
  }
  return events;
}

describe('corners: gas, brake and the line', () => {
  it('higher lanes carry more speed through a corner', () => {
    const race = approach(50);
    const P = playerCar(race);
    const low = cornerLimit(race, P);
    P.lane = 2;
    expect(cornerLimit(race, P)).toBeGreaterThan(low);
  });

  it('flat out into the bottom lane: the car goes loose and slides up a lane', () => {
    const race = approach(5);
    const events = runThroughTurn(race, null);
    expect(events.some((e) => e.type === 'loose')).toBe(true);
    expect(events.some((e) => e.type === 'slid-up')).toBe(true);
    expect(playerCar(race).laneTarget).toBe(1);
  });

  it('flat out in the top lane: nowhere to slide, so the car hits the wall', () => {
    const race = approach(5, race0Lanes() - 1);
    const P = playerCar(race);
    const events = runThroughTurn(race, null);
    expect(events.some((e) => e.type === 'wall')).toBe(true);
    expect(events.some((e) => e.type === 'slid-up')).toBe(false);
    expect(P.laneTarget).toBe(race.track.lanes - 1);
    expect(race.player.damage).toBeGreaterThan(0);
    expect(race.stats.contacts).toBeGreaterThan(0);
    // And it costs time against braking for the turn.
    const braked = approach(5 + 55, race0Lanes() - 1);
    runThroughTurn(braked, 50);
    const hot = approach(5 + 55, race0Lanes() - 1);
    runThroughTurn(hot, null);
    expect(playerCar(braked).s).toBeGreaterThan(playerCar(hot).s);
  });

  it('brake before the turn and the car holds the bottom, and comes out ahead', () => {
    const hot = approach(60);
    runThroughTurn(hot, null);
    const braked = approach(60);
    const events = runThroughTurn(braked, 50);
    expect(events.some((e) => e.type === 'loose')).toBe(false);
    expect(playerCar(braked).laneTarget).toBe(0);
    expect(playerCar(braked).s).toBeGreaterThan(playerCar(hot).s);
  });

  it('loose, a stab of Brake saves it before the car slides up', () => {
    const race = approach(5);
    const P = playerCar(race);
    setPush(race, true);
    const events: RaceEvent[] = [];
    for (let f = 0; f < 240; f++) {
      setBrake(race, race.loose > 0);
      step(race);
      events.push(...drainEvents(race));
    }
    expect(events.some((e) => e.type === 'loose')).toBe(true);
    expect(events.some((e) => e.type === 'slid-up')).toBe(false);
    expect(P.laneTarget).toBe(0);
  });

  it('letting off the gas coasts down; it does not hold speed', () => {
    const race = approach(400);
    const P = playerCar(race);
    setPush(race, false);
    const v0 = P.v;
    for (let f = 0; f < 60; f++) step(race);
    expect(P.v).toBeLessThan(v0 - 5);
  });
});
