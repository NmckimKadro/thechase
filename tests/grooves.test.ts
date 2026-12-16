import { describe, expect, it } from 'vitest';
import { TRACKS, trackById } from '../src/data/tracks';
import { cornerLimit, createRace, grooveAt, playerCar, step } from '../src/sim';
import { laneOffset, turnRadius } from '../src/sim/track';
import { LINE } from '../src/sim/tuning';
import { grooveTip } from '../src/ui/grooves';

/** Net corner speed of a lane: its limit × how much shorter (or longer) its line is. */
function netSpeed(trackId: string, s: number, lane: number): number {
  const track = trackById(trackId);
  const race = createRace({
    seed: 1,
    difficulty: 'pro',
    fieldSize: 1,
    laps: 3,
    playerSlot: 0,
    track,
  });
  while (race.phase === 'countdown') step(race);
  const P = playerCar(race);
  P.s = s;
  P.lane = P.laneTarget = lane;
  const geo = 1 - (LINE.shortcut * laneOffset(track, lane)) / turnRadius(track, s);
  return cornerLimit(race, P) * geo;
}

/** The middle of turn `i` (by `s`). */
function midTurn(trackId: string, i: number): number {
  const t = trackById(trackId).turns?.[i];
  if (!t) throw new Error(`${trackId} has no turn ${i}`);
  return (t.s0 + t.s1) / 2;
}

describe('track grooves', () => {
  it('the groove lane is the fastest way through the turn', () => {
    // Homestead: the top, against the wall.
    const mid = midTurn('south-beach', 0);
    expect(netSpeed('south-beach', mid, 2)).toBeGreaterThan(netSpeed('south-beach', mid, 0));
    expect(netSpeed('south-beach', mid, 2)).toBeGreaterThan(netSpeed('south-beach', mid, 1));
    // Martinsville: the bottom.
    const m2 = midTurn('blue-ridge', 0);
    expect(netSpeed('blue-ridge', m2, 0)).toBeGreaterThan(netSpeed('blue-ridge', m2, 2));
  });

  it('Phoenix: bottom in 1 and 2, top in 3 and 4', () => {
    // The line is on the backstretch (since 2018): turns 3 and 4 come first round the lap.
    const rm = trackById('red-mesa');
    expect(grooveAt(rm, midTurn('red-mesa', 0))).toEqual([2]);
    expect(grooveAt(rm, midTurn('red-mesa', 1))).toEqual([0]);
    // On the straight before a turn, the groove is the next turn's.
    expect(grooveAt(rm, (rm.turns?.[1]?.s0 ?? 0) - 5)).toEqual([0]);
  });

  it('superspeedways have no groove: the draft decides', () => {
    expect(trackById('bayshore').grooves).toBeUndefined();
    expect(trackById('thunder-flats').grooves).toBeUndefined();
  });

  it('the spotter names the groove on Rookie and Pro, never on Legend', () => {
    for (const t of TRACKS) {
      if (!t.grooves) continue;
      expect(grooveTip(t, 'pro'), t.id).toBeTruthy();
      expect(grooveTip(t, 'legend')).toBeNull();
    }
    expect(grooveTip(trackById('south-beach'), 'rookie')).toContain('Top');
  });
});
