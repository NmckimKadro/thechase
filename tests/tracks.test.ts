import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRACK_ID,
  SUNFLOWER,
  QUICK_RACE_TRACKS,
  TRACKS,
  trackById,
} from '../src/data/tracks';
import { chaseLapSeconds, chaseTrack } from '../src/chase/sim';

describe('tracks', () => {
  it('quick race has one of each kind; every track has a unique id', () => {
    expect(QUICK_RACE_TRACKS.map((t) => t.kind).sort()).toEqual([
      'intermediate',
      'short',
      'superspeedway',
    ]);
    expect(TRACKS.length).toBe(20);
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(TRACKS.length);
    expect(trackById(DEFAULT_TRACK_ID)).toBe(SUNFLOWER);
    expect(trackById('nope')).toBe(SUNFLOWER);
  });

  it('shows faster speeds on bigger tracks', () => {
    const short = TRACKS.find((t) => t.kind === 'short');
    const ss = TRACKS.find((t) => t.kind === 'superspeedway');
    if (!short || !ss) throw new Error('missing a kind');
    expect(short.mph).toBeLessThan(SUNFLOWER.mph);
    expect(ss.mph).toBeGreaterThan(SUNFLOWER.mph);
  });

  it('builds every track for the 3D race with a lap time', () => {
    for (const t of TRACKS) {
      expect(chaseTrack(t, 1).len).toBeGreaterThan(0);
      expect(chaseLapSeconds(t)).toBeGreaterThan(5);
    }
  });
});
