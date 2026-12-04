import { describe, expect, it } from 'vitest';
import {
  applyGrowth,
  DRIVER,
  driverSetup,
  endSeason,
  newDriver,
  overall,
  raceGrowth,
  RATING_KEYS,
} from '../src/career/driver';
import { NEUTRAL_CAR, runBotRace } from '../src/sim';

describe('driver ratings', () => {
  it('starts a new driver at one and a half stars, age 19', () => {
    const d = newDriver();
    expect(overall(d.ratings)).toBe(1.5);
    expect(d.age).toBe(19);
  });

  it('gives a neutral car at two and a half stars and a better one above', () => {
    expect(driverSetup(newDriver(2.5).ratings, 'short')).toEqual(NEUTRAL_CAR);
    const star = driverSetup(newDriver(5).ratings, 'short');
    expect(star.grip).toBeGreaterThan(1);
    expect(star.draft).toBeGreaterThan(1);
    expect(star.tireWear).toBeLessThan(1);
    expect(star.damage).toBeLessThan(1);
    expect(star.launch).toBeGreaterThan(1);
  });

  it('moves half a star when a bar fills or empties, and stays in range', () => {
    let d = newDriver();
    d = applyGrowth(d, { position: 1, gains: { short: 1 } });
    expect(d.ratings.short).toBe(2);
    expect(d.progress.short).toBe(0);
    d = applyGrowth(d, { position: 20, gains: { racecraft: -1 } });
    expect(d.ratings.racecraft).toBe(1);
    for (let i = 0; i < 20; i++) d = applyGrowth(d, { position: 1, gains: { short: 1 } });
    expect(d.ratings.short).toBe(5);
    for (let i = 0; i < 20; i++) d = applyGrowth(d, { position: 9, gains: { racecraft: -1 } });
    expect(d.ratings.racecraft).toBe(0.5);
  });

  it('grows the track-type rating with a good finish', () => {
    const r = runBotRace({
      seed: 1004,
      difficulty: 'rookie',
      fieldSize: 10,
      laps: 5,
      playerSlot: 6,
    });
    const g = raceGrowth(r.race);
    expect(g.position).toBe(r.position);
    if (r.position === 1) expect(g.gains[r.race.track.kind]).toBe(DRIVER.finish[0]);
    expect(g.gains.drafting).toBeGreaterThan(0);
    expect(g.gains.racecraft).toBeGreaterThan(0);
  });

  it('costs stars after a bad season and with age', () => {
    const d = newDriver(3, 34);
    const bad = endSeason(d, 20, 24);
    expect(bad.age).toBe(35);
    expect(bad.progress.short).toBeCloseTo(-DRIVER.badSeasonProgress);
    // Age 35: the best rating drops half a star.
    expect(RATING_KEYS.reduce((a, k) => a + bad.ratings[k], 0)).toBe(7 * 3 - 0.5);
    const good = endSeason(newDriver(3, 25), 3, 24);
    expect(good.ratings).toEqual(newDriver(3).ratings);
    expect(good.progress.short).toBe(0);
  });
});
