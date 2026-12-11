import { describe, expect, it } from 'vitest';
import { CAR_CLASSES, classTrack } from '../src/data/car-class';
import { lapsFor, RACE_MINUTES } from '../src/data/race-length';
import { chaseLapSeconds } from '../src/chase/sim';
import { SAND_COAST, STATE_LINE, SUNFLOWER } from '../src/data/tracks';
import { baseSpeed, looseMargin, playerCar, runBotRace, toMph } from '../src/sim';

/** Each item with the next one. */
function pairs<T>(xs: readonly T[]): [T, T][] {
  return xs.slice(1).map((x, i) => [xs[i] as T, x]);
}

const ORDER = [CAR_CLASSES.stock, CAR_CLASSES.truck, CAR_CLASSES.national, CAR_CLASSES.premier];

describe('car classes', () => {
  it('climb the ladder: more power and less forgiveness each series up', () => {
    for (const [lower, upper] of pairs(ORDER)) {
      expect(upper.power).toBeGreaterThan(lower.power);
      expect(upper.handling).toBeLessThan(lower.handling);
      expect(upper.mph).toBeGreaterThan(lower.mph);
    }
    // The Premier car is the sim's reference car: the balance targets were set on it.
    expect(CAR_CLASSES.premier.power).toBe(1);
    expect(CAR_CLASSES.premier.power / CAR_CLASSES.stock.power).toBeGreaterThan(1.15);
  });

  it('scale the sim speeds and the loose margin', () => {
    const stock = classTrack(SUNFLOWER, CAR_CLASSES.stock);
    const premier = classTrack(SUNFLOWER, CAR_CLASSES.premier);
    expect(baseSpeed(stock)).toBeLessThan(baseSpeed(premier));
    expect(looseMargin(stock)).toBeGreaterThan(looseMargin(premier));
    // At its own base speed each class shows its own mph.
    expect(toMph(baseSpeed(stock), stock)).toBe(stock.mph);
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

  it('run slower laps and lower top speeds in the lower series', () => {
    const laps = ORDER.map((cls) => {
      const t = classTrack(SUNFLOWER, cls);
      let best = 0;
      let top = 0;
      runBotRace(
        { seed: 7, difficulty: 'rookie', fieldSize: 10, laps: 6, playerSlot: 0, track: t },
        400,
        (race) => {
          best = race.stats.bestLap;
          top = Math.max(top, toMph(playerCar(race).v, t));
        },
      );
      if (process.env.CLASS_LAPS)
        console.log(`${cls.id}: best lap ${best.toFixed(2)} s, top ${top.toFixed(0)} mph`);
      return { best, top };
    });
    for (const [lower, upper] of pairs(laps)) {
      expect(upper.best).toBeLessThan(lower.best);
      expect(upper.top).toBeGreaterThan(lower.top);
    }
  });
});
