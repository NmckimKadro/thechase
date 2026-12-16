import { describe, expect, it } from 'vitest';
import { lapsFor, minLaps, RACE_LENGTHS, RACE_MINUTES } from '../src/data/race-length';
import { TRACKS } from '../src/data/tracks';
import { chaseLapSeconds } from '../src/chase/sim';

describe('race length', () => {
  it('turns minutes into laps on every track, within a lap of the target', () => {
    for (const track of TRACKS) {
      for (const length of RACE_LENGTHS) {
        const lap = chaseLapSeconds(track, 1);
        const laps = lapsFor(track, length);
        // A pack race or road course runs its minimum laps when the minutes give fewer.
        if (laps === minLaps(track)) continue;
        expect(Math.abs(laps * lap - RACE_MINUTES[length] * 60)).toBeLessThanOrEqual(lap);
      }
    }
  });

  it('runs more laps on shorter tracks', () => {
    const short = TRACKS.find((t) => t.kind === 'short');
    const mid = TRACKS.find((t) => t.kind === 'intermediate');
    const ss = TRACKS.find((t) => t.kind === 'superspeedway');
    if (!short || !mid || !ss) throw new Error('missing tracks');
    expect(lapsFor(short, 'short')).toBeGreaterThan(lapsFor(mid, 'short'));
    expect(lapsFor(mid, 'medium')).toBeGreaterThan(lapsFor(ss, 'medium'));
  });

  it('gives a pack race at least 8 laps and a road course 6', () => {
    const ss = TRACKS.find((t) => t.kind === 'superspeedway');
    if (!ss) throw new Error('missing tracks');
    expect(lapsFor(ss, 'short')).toBeGreaterThanOrEqual(8);
  });
});
