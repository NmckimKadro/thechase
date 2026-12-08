import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRACK_ID,
  SUNFLOWER,
  QUICK_RACE_TRACKS,
  TRACKS,
  trackById,
} from '../src/data/tracks';
import { createRace, cornerLimit, playerCar, PROTOTYPE_OVAL, toMph } from '../src/sim';

describe('tracks', () => {
  it('quick race has one of each kind; every track has 3 or 4 lanes and a unique id', () => {
    expect(QUICK_RACE_TRACKS.map((t) => t.kind).sort()).toEqual([
      'intermediate',
      'short',
      'superspeedway',
    ]);
    expect(TRACKS.length).toBe(20);
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(TRACKS.length);
    for (const t of TRACKS) expect([3, 4]).toContain(t.lanes);
    expect(trackById(DEFAULT_TRACK_ID)).toBe(SUNFLOWER);
    expect(trackById('nope')).toBe(SUNFLOWER);
  });

  it('keeps the intermediate on the prototype geometry the balance targets were set on', () => {
    for (const k of ['straight', 'radius', 'laneWidth', 'lanes', 'corner', 'tireWear'] as const) {
      expect(SUNFLOWER[k]).toBe(PROTOTYPE_OVAL[k]);
    }
  });

  it('reads slower on a short track and faster on a superspeedway', () => {
    const [short, , ss] = TRACKS;
    expect(toMph(88, short)).toBeLessThan(toMph(88, SUNFLOWER));
    expect(toMph(88, ss)).toBeGreaterThan(toMph(88, SUNFLOWER));
  });

  it('makes the short track brake harder than the intermediate', () => {
    const short = TRACKS.find((t) => t.kind === 'short');
    if (!short) throw new Error('no short track');
    const limit = (track: typeof short) => {
      const race = createRace({
        seed: 1,
        difficulty: 'pro',
        fieldSize: 4,
        laps: 3,
        playerSlot: 0,
        track,
      });
      return cornerLimit(race, playerCar(race));
    };
    expect(limit(short)).toBeLessThan(limit(SUNFLOWER));
  });
});
