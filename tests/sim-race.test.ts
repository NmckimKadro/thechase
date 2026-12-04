import { describe, expect, it } from 'vitest';
import {
  createOval,
  createRace,
  currentLap,
  drainEvents,
  playerCar,
  position,
  runningOrder,
  setPush,
  spotter,
  step,
  type RaceConfig,
  type RaceEvent,
} from '../src/sim';

const DT = 1 / 60;

function runToFinish(config: RaceConfig, maxSeconds = 600) {
  const race = createRace(config);
  const events: RaceEvent[] = [];
  setPush(race, true);
  for (let f = 0; f < maxSeconds * 60 && race.phase !== 'finished'; f++) {
    step(race, DT);
    events.push(...drainEvents(race));
  }
  return { race, events };
}

describe('race setup', () => {
  it('builds a double-file grid of the requested size with the player in their slot', () => {
    const race = createRace({ seed: 7, difficulty: 'pro', fieldSize: 40, laps: 3, playerSlot: 25 });
    expect(race.cars).toHaveLength(40);
    expect(playerCar(race).isPlayer).toBe(true);
    expect(race.cars.filter((c) => c.isPlayer)).toHaveLength(1);
    // Slot 25 is the outside of row 13. Cars side by side share a position until one pulls ahead.
    expect(position(race, playerCar(race))).toBe(25);
    expect(new Set(race.cars.map((c) => c.num)).size).toBe(40);
    expect(race.cars.map((c) => c.lane)).toEqual(race.cars.map((_, i) => i % 2));
  });

  it('rejects a player slot outside the field', () => {
    expect(() =>
      createRace({ seed: 1, difficulty: 'rookie', fieldSize: 10, laps: 5, playerSlot: 10 }),
    ).toThrow();
  });
});

describe('race length and field size are inputs', () => {
  it.each([
    [10, 2],
    [24, 5],
    [40, 8],
  ])('%i cars, %i laps: the race runs to the checkered flag', (fieldSize, laps) => {
    const { race, events } = runToFinish({
      seed: fieldSize * 100 + laps,
      difficulty: 'rookie',
      fieldSize,
      laps,
      playerSlot: fieldSize - 1,
    });
    expect(race.phase).toBe('finished');
    expect(currentLap(race)).toBe(laps);
    const lapEvents = events.filter((e) => e.type === 'lap');
    expect(lapEvents.map((e) => (e.type === 'lap' ? e.lap : 0))).toEqual(
      Array.from({ length: laps - 1 }, (_, i) => i + 2),
    );
    const finish = events.at(-1);
    expect(finish?.type).toBe('finished');
    expect(runningOrder(race)).toHaveLength(fieldSize);
  });

  it('supports four-lane tracks', () => {
    const track = createOval({ straight: 300, radius: 120, laneWidth: 9, lanes: 4 });
    const race = createRace({
      seed: 3,
      difficulty: 'pro',
      fieldSize: 30,
      laps: 2,
      playerSlot: 0,
      track,
    });
    while (race.phase !== 'race') step(race, DT);
    // Pole sits in lane 0: the wall is below and three lanes are above.
    expect(spotter(race, -1)).toBe('wall');
    expect(spotter(race, 1)).not.toBe('wall');
  });
});

describe('determinism', () => {
  it('the same seed and inputs give the same race', () => {
    const config: RaceConfig = {
      seed: 99,
      difficulty: 'pro',
      fieldSize: 20,
      laps: 3,
      playerSlot: 12,
    };
    const a = runToFinish(config).race;
    const b = runToFinish(config).race;
    expect(b.cars.map((c) => [c.s, c.lane, c.v])).toEqual(a.cars.map((c) => [c.s, c.lane, c.v]));
    expect(b.clock).toBe(a.clock);
  });

  it('a different seed gives a different race', () => {
    const base = { difficulty: 'pro', fieldSize: 20, laps: 3, playerSlot: 12 } as const;
    const a = runToFinish({ ...base, seed: 1 }).race;
    const b = runToFinish({ ...base, seed: 2 }).race;
    expect(b.cars.map((c) => c.s)).not.toEqual(a.cars.map((c) => c.s));
  });
});
