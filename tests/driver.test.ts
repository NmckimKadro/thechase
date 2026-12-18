import { describe, expect, it } from 'vitest';
import {
  applyGrowth,
  DRIVER,
  driverSetup,
  endSeason,
  newDriver,
  overall,
  overallRating,
  raceGrowth,
  ratingFor,
  RATING_KEYS,
  starProgress,
  starsOf,
} from '../src/career/driver';
import { NEUTRAL_CAR } from '../src/sim';
import { fieldConfig, resultAt } from '../src/chase/plan';
import { trackById } from '../src/data/tracks';

describe('driver ratings', () => {
  it('starts a new driver at 52, a star and a half, age 19', () => {
    const d = newDriver();
    expect(overallRating(d.ratings)).toBe(52);
    expect(overall(d.ratings)).toBe(1.5);
    expect(d.age).toBe(19);
  });

  it('sets stars from the number: 52 is 1.5, 70 is 3, 82 is 4, 94 and up is 5', () => {
    expect(starsOf(52)).toBe(1.5);
    expect(starsOf(57.9)).toBe(1.5);
    expect(starsOf(58)).toBe(2);
    expect(starsOf(70)).toBe(3);
    expect(starsOf(82)).toBe(4);
    expect(starsOf(93)).toBe(4.5);
    expect(starsOf(94)).toBe(5);
    expect(starsOf(100)).toBe(5);
    expect(starsOf(1)).toBe(0.5);
    expect(ratingFor(3)).toBe(70);
    expect(starProgress(52)).toBe(0);
    expect(starProgress(55)).toBeCloseTo(0.5);
  });

  it('gives a neutral car at two and a half stars and a better one above', () => {
    expect(driverSetup(newDriver(2.5).ratings, 'short')).toEqual(NEUTRAL_CAR);
    const star = driverSetup(newDriver(5).ratings, 'short');
    expect(star.grip).toBeGreaterThan(1);
    expect(star.damage).toBeLessThan(1);
  });

  it('moves 6 points for a full unit of progress, and stays in range', () => {
    let d = newDriver();
    d = applyGrowth(d, { position: 1, gains: { short: 1 } });
    expect(d.ratings.short).toBe(58);
    d = applyGrowth(d, { position: 20, gains: { racecraft: -1 } });
    expect(d.ratings.racecraft).toBe(46);
    for (let i = 0; i < 200; i++) d = applyGrowth(d, { position: 1, gains: { short: 1 } });
    expect(d.ratings.short).toBe(100);
    for (let i = 0; i < 50; i++) d = applyGrowth(d, { position: 9, gains: { racecraft: -1 } });
    expect(d.ratings.racecraft).toBe(1);
  });

  it('caps a race by difficulty and slows down above 90', () => {
    let d = newDriver();
    for (let i = 0; i < 50; i++) d = applyGrowth(d, { position: 1, gains: { short: 1 }, cap: 75 });
    expect(d.ratings.short).toBe(75);
    // A Pro race can't pull a Legend-earned 95 down, and can't lift it.
    const high = { ...d, ratings: { ...d.ratings, short: 95 } };
    expect(applyGrowth(high, { position: 1, gains: { short: 1 }, cap: 90 }).ratings.short).toBe(95);
    // A win at 90 on Legend is worth less than a win at 60.
    const at = (r: number) =>
      applyGrowth(
        { ...d, ratings: { ...d.ratings, short: r } },
        {
          position: 1,
          gains: { short: 1 },
          cap: 100,
        },
      ).ratings.short - r;
    expect(at(60)).toBe(6);
    expect(at(90)).toBeLessThan(4);
    expect(at(97)).toBeLessThan(2);
  });

  it('grows the track-type rating with a good finish', () => {
    const config = fieldConfig({
      seed: 1004,
      difficulty: 'rookie',
      fieldSize: 10,
      laps: 5,
      playerSlot: 6,
      track: trackById('lone-pine'),
    });
    const r = resultAt(config, 1, { stats: { passes: 6, draftSeconds: 40 } });
    const g = raceGrowth(r);
    expect(g.position).toBe(1);
    expect(g.cap).toBe(DRIVER.cap.rookie);
    expect(g.gains[config.track.kind]).toBe(DRIVER.finish[0]);
    expect(g.gains.drafting).toBeGreaterThan(0);
    expect(g.gains.racecraft).toBeGreaterThan(0);
  });

  it('costs points after a bad season and with age', () => {
    const d = newDriver(3, 34);
    const bad = endSeason(d, 20, 24);
    expect(bad.age).toBe(35);
    // A bad season costs track-type progress; age 35 takes 6 off the best.
    expect(bad.ratings.short).toBeCloseTo(70 - DRIVER.badSeasonProgress * DRIVER.unit - 0);
    expect(RATING_KEYS.reduce((a, k) => a + bad.ratings[k], 0)).toBeCloseTo(
      6 * 70 - 3 * DRIVER.badSeasonProgress * DRIVER.unit - DRIVER.unit,
    );
    const good = endSeason(newDriver(3, 25), 3, 24);
    expect(good.ratings).toEqual(newDriver(3).ratings);
  });
});
