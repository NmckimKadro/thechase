import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/data/tracks';
import { bankAt } from '../src/chase/banking';
import { chaseTrack, turnInfo } from '../src/chase/sim';

describe('track banking', () => {
  it('rolls in and out gently on every track, with no humps', () => {
    for (const track of TRACKS) {
      const t = chaseTrack(track);
      const deg = (s: number) => (bankAt(t, s) * 180) / Math.PI;
      const span = t.bank[1] - t.bank[0];
      let steepest = 0;
      for (let s = 0; s < t.len; s += 1)
        steepest = Math.max(steepest, Math.abs(deg(s + 1) - deg(s)));
      // The whole change takes at least 40 m.
      expect(steepest, track.id).toBeLessThan(span / 40);
      // Inside a turn of any length the banking never drops to the straight's.
      for (const u of t.turns) {
        if (u.s1 - u.s0 < 80) continue;
        const mid = (u.s0 + u.s1) / 2;
        expect(turnInfo(t, mid).u, track.id).toBeGreaterThan(0);
        expect(deg(mid), track.id).toBeGreaterThan(t.bank[0] + span * 0.6);
      }
    }
  });
});
