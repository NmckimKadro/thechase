import { describe, expect, it } from 'vitest';
import {
  carSetup,
  MAX_LEVEL,
  newShop,
  seasonUpkeep,
  shopBills,
  TEAM_CAR,
  teamCarPace,
  upgrade,
  upgradeCost,
  upgradeShop,
} from '../src/career/facilities';
import { NEUTRAL_CAR } from '../src/sim';
import { fieldConfig, runFor, runRace, setupFor } from '../src/chase/plan';
import { createChaseRace, stepChase } from '../src/chase/sim';
import { trackById } from '../src/data/tracks';

const plain = {
  seed: 3,
  difficulty: 'pro' as const,
  fieldSize: 1,
  laps: 3,
  playerSlot: 0,
  track: trackById('lone-pine'),
};

const cost = (l: number) => upgradeCost(l) ?? Infinity;
const even = (n: number) => ({ engine: n, chassis: n, body: n });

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
    expect(top.grip).toBeGreaterThan(1);
    expect(top.damage).toBeLessThan(1);
  });

  it('makes the car faster', () => {
    const run = (car = NEUTRAL_CAR) => {
      const config = { ...fieldConfig({ ...plain, fieldSize: 1 }), car };
      const race = createChaseRace(setupFor(runFor(config)));
      for (let i = 0; i < 60 * 30; i++) stepChase(race, null);
      return race.player.lap * race.t.len + race.player.s;
    };
    expect(run(carSetup(even(10)))).toBeGreaterThan(run());
  });

  it('runs a race with its car the same way twice', () => {
    const config = {
      ...fieldConfig({ ...plain, fieldSize: 10, laps: 2, playerSlot: 6 }),
      car: carSetup(even(8)),
    };
    expect(runRace(config).result).toEqual(runRace(config).result);
  });
});

describe('shop bills', () => {
  it('runs free up to level 5 and costs more for each level above it', () => {
    expect(shopBills(even(5))).toBe(0);
    expect(shopBills(even(2))).toBe(0);
    let last = 0;
    for (let l = 6; l <= MAX_LEVEL; l++) {
      const bills = shopBills(even(l));
      expect(bills).toBeGreaterThan(last);
      last = bills;
    }
  });

  it('scales with the series pay', () => {
    expect(shopBills(even(10), 4)).toBe(Math.round(3 * 3.6 * 4));
  });
});

describe('facility upkeep', () => {
  it('drops an idle shop a level about every other season and spares a fresh one', () => {
    let shop = newShop(even(5));
    const r1 = seasonUpkeep(shop, 1);
    expect(r1.dropped).toEqual([]);
    shop = r1.shop;
    // Season 2: two seasons idle, so the extra wear tips every shop over.
    const r2 = seasonUpkeep(shop, 2);
    expect(r2.dropped).toEqual(['engine', 'chassis', 'body']);
    expect(r2.shop.facilities.engine).toBe(4);
    // Upgraded this season: wear clears, and no stale wear next time.
    const bought = upgradeShop(r2.shop, 1_000_000, 'engine', 3);
    expect(bought?.shop.wear.engine).toBe(0);
    const r3 = seasonUpkeep(bought?.shop ?? r2.shop, 3);
    expect(r3.dropped).not.toContain('engine');
    expect(r3.shop.facilities.engine).toBe(5);
  });

  it('never drops a shop below level 1', () => {
    let shop = newShop(even(1));
    for (let y = 1; y < 10; y++) shop = seasonUpkeep(shop, y).shop;
    expect(shop.facilities).toEqual(even(1));
  });

  it('gives AI cars pace from their team, measured from the front-runners', () => {
    const cars = [
      { team: 9, stars: 5 },
      { team: 9, stars: 4.5 },
      { team: 7, stars: 4.5 },
      { team: 5, stars: 4 },
      { team: 5, stars: 4 },
      { team: 3, stars: 3 },
    ];
    const pace = teamCarPace(cars);
    // The five best drivers' teams average 7: that's par.
    expect(pace[2]).toBeCloseTo(0);
    expect(pace[0]).toBeCloseTo(2 * TEAM_CAR.perLevel);
    expect(pace[5]).toBeCloseTo(-4 * TEAM_CAR.perLevel);
    const run = (car: number) => {
      const config = fieldConfig({ ...plain, fieldSize: 2 });
      const traits = [{ rating: 3, style: 'clean' as const, car }];
      const entries = setupFor(runFor({ ...config, aiTraits: traits })).entries;
      return entries.find((e) => e.num !== '88')?.pace ?? 0;
    };
    expect(run(0.003) - run(0)).toBeCloseTo(0.003);
  });
});
