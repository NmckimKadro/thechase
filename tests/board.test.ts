import { describe, expect, it } from 'vitest';
import { createRace, playerCar, step } from '../src/sim';
import { boardRows, formatGap } from '../src/ui/board';

function raceWithPlayerAt(slot: number, field = 40) {
  const race = createRace({
    seed: 5,
    difficulty: 'pro',
    fieldSize: field,
    laps: 3,
    playerSlot: slot,
  });
  // Spread the grid out so nobody is tied.
  race.cars.forEach((c, i) => (c.s = 1000 - i * 20));
  return race;
}

describe('running order board', () => {
  it('back in the pack: leader, then two ahead, you, two behind', () => {
    const rows = boardRows(raceWithPlayerAt(20));
    expect(rows.map((r) => r.position)).toEqual([1, 19, 20, 21, 22, 23]);
    expect(rows[1]?.gapBefore).toBe(true);
    expect(rows.find((r) => r.isPlayer)?.position).toBe(21);
  });

  it('near the front: the top five, plus the car just behind you', () => {
    expect(boardRows(raceWithPlayerAt(1)).map((r) => r.position)).toEqual([1, 2, 3, 4, 5]);
    expect(boardRows(raceWithPlayerAt(4)).map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('gaps are seconds: negative ahead, positive behind', () => {
    const race = raceWithPlayerAt(20);
    playerCar(race).v = 80;
    const rows = boardRows(race);
    const ahead = rows.find((r) => r.position === 20);
    const behind = rows.find((r) => r.position === 22);
    expect(ahead?.gap).toBeCloseTo(-0.25);
    expect(behind?.gap).toBeCloseTo(0.25);
    if (!ahead || !behind) throw new Error('missing rows');
    expect(formatGap(ahead)).toBe('\u22120.3');
    expect(formatGap(behind)).toBe('+0.3');
  });

  it('cars a lap or more away show laps instead of seconds', () => {
    const race = raceWithPlayerAt(20);
    const leader = boardRows(race)[0];
    if (!leader) throw new Error('missing row');
    leader.car.s += race.track.length * 2;
    const again = boardRows(race)[0];
    if (!again) throw new Error('missing row');
    expect(formatGap(again)).toBe('\u22122 laps');
  });

  it('works in a small field and mid-race', () => {
    const race = createRace({
      seed: 1,
      difficulty: 'rookie',
      fieldSize: 3,
      laps: 1,
      playerSlot: 2,
    });
    for (let i = 0; i < 300; i++) step(race);
    expect(boardRows(race)).toHaveLength(3);
  });
});
