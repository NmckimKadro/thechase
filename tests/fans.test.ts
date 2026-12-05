import { describe, expect, it } from 'vitest';
import { afterRace, appeal, FANS, newFans, rivalNumbers } from '../src/career/fans';
import { createRace, playerCar, replayRace, runBotRace, type RaceState } from '../src/sim';

/** A finished-looking race: the bot drives, then the stats are set by hand. */
function race(over: Partial<RaceState['stats']> = {}): RaceState {
  const r = runBotRace(
    { seed: 1004, difficulty: 'pro', fieldSize: 10, laps: 2, playerSlot: 0 },
    120,
  );
  Object.assign(r.race.stats, { contacts: 0, hits: [], wrecked: [] }, over);
  return r.race;
}

describe('fans, rep and rivals', () => {
  it('grows fans more for a clean race and a bigger fan zone', () => {
    const clean = afterRace(newFans(), race(), 1);
    const dirty = afterRace(newFans(), race({ contacts: 1, hits: [3] }), 1);
    const zone = afterRace(newFans(), race(), 10);
    expect(clean.fans).toBeGreaterThan(dirty.fans);
    expect(zone.fans).toBeGreaterThan(clean.fans);
    expect(clean.rep).toBe(FANS.repClean);
    expect(clean.state.fans).toBe(FANS.startFans + clean.fans);
  });

  it('makes a rival of a car you wreck, or hit three times, and it cools off', () => {
    const r = race({ contacts: 4, wrecked: [2], hits: [2, 5, 5, 5] });
    const num = (id: number) => r.cars[id]?.num ?? '';
    const res = afterRace(newFans(), r, 1);
    expect(new Set(res.newRivals)).toEqual(new Set([num(2), num(5)]));
    expect(res.rep).toBe(FANS.repWreck + 2 * FANS.repContact);
    let state = res.state;
    for (let i = 0; i < FANS.rivalRaces - 1; i++) state = afterRace(state, race(), 1).state;
    expect(rivalNumbers(state)).toHaveLength(2);
    state = afterRace(state, race(), 1).state;
    expect(rivalNumbers(state)).toHaveLength(0);
  });

  it('starts rivals in the race with a grudge that lasts', () => {
    const r = createRace({
      seed: 3,
      difficulty: 'pro',
      fieldSize: 10,
      laps: 3,
      playerSlot: 6,
      rivals: ['3'],
    });
    const rival = r.cars.find((c) => c.num === '3');
    expect(rival?.rival).toBe(true);
    expect(r.cars.filter((c) => c.rival)).toHaveLength(1);
    const again = replayRace(r.setup, []);
    expect(again.cars.find((c) => c.num === '3')?.rival).toBe(true);
    expect(playerCar(r).rival).toBeFalsy();
  });

  it('rates appeal from fans, rep and stars', () => {
    expect(appeal(newFans(), 0.5)).toBeLessThan(0.2);
    expect(appeal({ fans: 200_000, rep: 100, rivals: [] }, 5)).toBe(1);
  });
});
