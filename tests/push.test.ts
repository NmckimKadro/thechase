import { describe, expect, it } from 'vitest';
import { SAND_COAST, SUNFLOWER } from '../src/data/tracks';
import { createRace, step, type Car, type RaceState } from '../src/sim/race';
import { BUMPER_GAP } from '../src/sim/tuning';

/**
 * Bump drafting: on a superspeedway a line of three AI cars nose to tail
 * outruns a lone AI car alongside. Elsewhere nobody pushes.
 */
function lineVsLone(track: typeof SAND_COAST): { line: number; lone: number; race: RaceState } {
  const race = createRace({
    seed: 3,
    difficulty: 'rookie',
    fieldSize: 5,
    laps: 50,
    playerSlot: 4,
    track,
  });
  race.phase = 'race';
  const car = (i: number): Car => {
    const c = race.cars[i];
    if (!c) throw new Error('no car ' + i);
    return c;
  };
  const [lone, a, b, c, player] = [car(0), car(1), car(2), car(3), car(4)];
  const s0 = 1000;
  // A lone car in lane 0; a three-car line in lane 2; the player far behind.
  const place = (k: Car, s: number, lane: number) => {
    k.s = s;
    k.lane = k.laneTarget = lane;
    k.v = 85;
    k.pace = 1;
    k.cooldown = 99;
    k.style = 'clean';
  };
  place(lone, s0, 0);
  place(a, s0, 2);
  place(b, s0 - BUMPER_GAP - 1, 2);
  place(c, s0 - 2 * BUMPER_GAP - 2, 2);
  player.s = s0 - 400;
  player.lane = player.laneTarget = 1;
  for (let i = 0; i < 60 * 5; i++) step(race);
  return { line: a.s, lone: lone.s, race };
}

describe('bump drafting', () => {
  it('a line outruns a lone car on a superspeedway', () => {
    const { line, lone, race } = lineVsLone(SAND_COAST);
    expect(line - lone).toBeGreaterThan(8);
    expect(race.cars[1]?.line).toBe(2);
  });
  it('nobody pushes on other tracks', () => {
    const { race } = lineVsLone(SUNFLOWER);
    expect(race.cars.every((c) => !c.line)).toBe(true);
  });
});
