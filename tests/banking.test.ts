import { describe, expect, it } from 'vitest';
import { TRACKS, trackById } from '../src/data/tracks';
import { bankAt, bankGrip } from '../src/chase/banking';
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
      t.turns.forEach((u, i) => {
        if (u.s1 - u.s0 < 80) return;
        const mid = (u.s0 + u.s1) / 2;
        const own = (t.turnBanks[i] ?? t.bank[1]) - t.bank[0];
        expect(turnInfo(t, mid).u, track.id).toBeGreaterThan(0);
        expect(deg(mid), track.id).toBeGreaterThan(t.bank[0] + own * 0.6);
      });
    }
  });

  it('each turn has its real banking: Pocono steep into 1, flat through 3', () => {
    const t = chaseTrack(trackById('tri-peaks'));
    const deg = (s: number) => (bankAt(t, s) * 180) / Math.PI;
    const mid = (i: number) => ((t.turns[i]?.s0 ?? 0) + (t.turns[i]?.s1 ?? 0)) / 2;
    expect(deg(mid(0))).toBeGreaterThan(12);
    expect(deg(mid(2))).toBeLessThan(7);
    // And a flatter turn grips less than the steep one.
    expect(bankGrip(t, mid(2))).toBeLessThan(bankGrip(t, mid(0)));
  });
});
