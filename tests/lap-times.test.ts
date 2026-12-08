import { describe, expect, it } from 'vitest';
import { createRace, step } from '../src/sim';
import { lapBanner, lapBox, lapClock } from '../src/ui/lap-times';

describe('lap times', () => {
  it('formats lap times', () => {
    expect(lapClock(0)).toBe('--.--');
    expect(lapClock(21.842)).toBe('21.84');
    expect(lapClock(9.5)).toBe('9.50');
    expect(lapClock(64.2)).toBe('1:04.20');
    expect(lapClock(59.999)).toBe('1:00.00');
  });

  it('shows dashes and no banner before a timed lap', () => {
    const st = { lastLap: 0, lastLapNo: 0, bestLap: 0 };
    expect(lapBox(st)).toEqual({ last: '--.--', best: '--.--', state: 'none' });
    expect(lapBanner(st)).toBeNull();
  });

  it('calls a new best, and how far a slower lap missed it', () => {
    expect(lapBanner({ lastLap: 21.4, lastLapNo: 3, bestLap: 21.4 })).toEqual({
      title: 'Lap 3',
      time: '21.40',
      note: 'New best',
      state: 'best',
    });
    const slow = { lastLap: 21.95, lastLapNo: 4, bestLap: 21.4 };
    expect(lapBanner(slow)?.note).toBe('+0.55');
    expect(lapBox(slow).state).toBe('slower');
  });

  it('times the player in a race', () => {
    const race = createRace({
      seed: 7,
      difficulty: 'rookie',
      fieldSize: 10,
      laps: 4,
      playerSlot: 4,
    });
    race.push = true;
    let seen = 0;
    for (let i = 0; i < 60 * 200 && race.phase !== 'finished'; i++) {
      step(race);
      if (race.stats.lastLapNo !== seen) {
        seen = race.stats.lastLapNo;
        expect(race.stats.lastLap).toBeGreaterThan(0);
        expect(race.stats.bestLap).toBeLessThanOrEqual(race.stats.lastLap);
      }
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });
});
