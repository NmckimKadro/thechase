import { describe, expect, it } from 'vitest';
import { carSetup, MAX_LEVEL, purseScale, upgrade, upgradeCost } from '../src/career/facilities';
import { earningsFor } from '../src/data/purse';
import { createRace, NEUTRAL_CAR, playerCar, replayRace, runBotRace, step } from '../src/sim';

const cost = (l: number) => upgradeCost(l) ?? Infinity;
const even = (n: number) => ({ engine: n, chassis: n, body: n, fanZone: n });

describe('facilities and money', () => {
  it('costs more for each level and stops at 10', () => {
    for (let l = 1; l < MAX_LEVEL - 1; l++) {
      expect(cost(l + 1)).toBeGreaterThan(cost(l));
    }
    expect(upgradeCost(MAX_LEVEL)).toBeNull();
  });

  it('buys a level only with the money for it', () => {
    const f = even(3);
    const price = cost(3);
    expect(upgrade(f, price - 1, 'engine')).toBeNull();
    const bought = upgrade(f, price + 500, 'engine');
    expect(bought?.facilities.engine).toBe(4);
    expect(bought?.money).toBe(500);
    expect(f.engine).toBe(3);
    expect(upgrade(even(10), 10_000_000, 'body')).toBeNull();
  });

  it('gives a neutral car at level 5 and a better one higher up', () => {
    expect(carSetup(even(5))).toEqual(NEUTRAL_CAR);
    const top = carSetup(even(10));
    expect(top.speed).toBeGreaterThan(1);
    expect(top.tireWear).toBeLessThan(1);
    expect(top.damage).toBeLessThan(1);
    expect(top.draft).toBeGreaterThan(1);
    expect(purseScale(even(1))).toBe(1);
    expect(earningsFor(1, 20, 2, purseScale(even(10))).total).toBeGreaterThan(
      earningsFor(1, 20, 2).total,
    );
  });

  it('makes the car faster down the straight and wear its tires slower', () => {
    const run = (car = NEUTRAL_CAR) => {
      const race = createRace({
        seed: 3,
        difficulty: 'pro',
        fieldSize: 1,
        laps: 3,
        playerSlot: 0,
        car,
      });
      race.push = true;
      for (let i = 0; i < 60 * 30; i++) step(race);
      return { s: playerCar(race).s, tire: race.player.tire };
    };
    const base = run();
    const top = run(carSetup(even(10)));
    expect(top.s).toBeGreaterThan(base.s);
    expect(top.tire).toBeGreaterThan(base.tire);
  });

  it('replays a race with its car the same way', () => {
    const car = carSetup(even(8));
    const r = runBotRace(
      { seed: 9, difficulty: 'pro', fieldSize: 10, laps: 2, playerSlot: 6, car },
      200,
    );
    const again = replayRace(r.race.setup, r.race.inputs);
    expect(playerCar(again).s).toBe(playerCar(r.race).s);
  });
});
