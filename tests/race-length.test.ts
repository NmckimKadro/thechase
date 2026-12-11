import { describe, expect, it } from 'vitest';
import { lapSeconds, lapsFor, RACE_LENGTHS, RACE_MINUTES } from '../src/data/race-length';
import { TRACKS } from '../src/data/tracks';

describe('race length', () => {
  it('turns minutes into laps on every track, within a lap of the target', () => {
    for (const track of TRACKS) {
      for (const length of RACE_LENGTHS) {
        const seconds = lapsFor(track, length) * lapSeconds(track);
        expect(Math.abs(seconds - RACE_MINUTES[length] * 60)).toBeLessThanOrEqual(
          lapSeconds(track),
        );
      }
    }
  });

  it('runs more laps on shorter tracks', () => {
    const [short, mid, ss] = TRACKS;
    if (!short || !mid || !ss) throw new Error('missing tracks');
    expect(lapsFor(short, 'short')).toBeGreaterThan(lapsFor(mid, 'short'));
    expect(lapsFor(mid, 'short')).toBeGreaterThan(lapsFor(ss, 'short'));
  });
});
