import { describe, expect, it } from 'vitest';
import { CAR_CLASSES, classTrack } from '../src/data/car-class';
import { lapsFor, RACE_MINUTES } from '../src/data/race-length';
import { chaseLapSeconds } from '../src/chase/sim';
import { SAND_COAST, STATE_LINE, SUNFLOWER } from '../src/data/tracks';
import { fieldConfig, runRace } from '../src/chase/plan';

/** Each item with the next one. */
function pairs<T>(xs: readonly T[]): [T, T][] {
  return xs.slice(1).map((x, i) => [xs[i] as T, x]);
}

const ORDER = [CAR_CLASSES.stock, CAR_CLASSES.truck, CAR_CLASSES.national, CAR_CLASSES.premier];

describe('car classes', () => {
  it('climb the ladder: more power each series up', () => {
    for (const [lower, upper] of pairs(ORDER)) {
      expect(upper.power).toBeGreaterThan(lower.power);
      expect(upper.mph).toBeGreaterThan(lower.mph);
    }
    // The Premier car is the race's reference car.
    expect(CAR_CLASSES.premier.power).toBe(1);
    expect(CAR_CLASSES.premier.power / CAR_CLASSES.stock.power).toBeGreaterThan(1.15);
  });

  it('carry their power and mph onto the track', () => {
    const stock = classTrack(SUNFLOWER, CAR_CLASSES.stock);
    const premier = classTrack(SUNFLOWER, CAR_CLASSES.premier);
    expect(stock.power).toBe(CAR_CLASSES.stock.power);
    expect(premier.power).toBe(1);
    expect(chaseLapSeconds(stock, stock.power)).toBeGreaterThan(chaseLapSeconds(premier, 1));
    expect(stock.mph).toBeLessThan(premier.mph);
  });

  it('keep race lengths in minutes: slower laps, fewer of them', () => {
    for (const track of [STATE_LINE, SUNFLOWER, SAND_COAST]) {
      const stock = classTrack(track, CAR_CLASSES.stock);
      const premier = classTrack(track, CAR_CLASSES.premier);
      expect(lapsFor(stock, 'long')).toBeLessThan(lapsFor(premier, 'long'));
      const minutes = (lapsFor(stock, 'long') * chaseLapSeconds(stock, stock.power ?? 1)) / 60;
      expect(Math.abs(minutes - RACE_MINUTES.long)).toBeLessThan(1);
    }
  });

  it('run slower laps in the lower series', () => {
    const laps = ORDER.map((cls) => {
      const track = classTrack(SUNFLOWER, cls);
      const config = fieldConfig({
        seed: 7,
        difficulty: 'rookie',
        fieldSize: 1,
        laps: 3,
        playerSlot: 0,
        track,
      });
      const best = runRace(config).result.stats.bestLap;
      if (process.env.CLASS_LAPS) console.log(`${cls.id}: best lap ${best.toFixed(2)} s`);
      return best;
    });
    for (const [lower, upper] of pairs(laps)) expect(upper).toBeLessThan(lower);
  });
});
