import { describe, expect, it } from 'vitest';
import {
  carAhead,
  createRace,
  drainEvents,
  playerCar,
  position,
  step,
  trackGap,
  type DriverTraits,
  type RaceState,
} from '../src/sim';
import { CAR_LENGTH, PLAYER } from '../src/sim/tuning';
import { DRIVERS } from '../src/data/roster';

function green(race: RaceState): RaceState {
  while (race.phase === 'countdown') step(race);
  drainEvents(race);
  return race;
}

const all = (t: DriverTraits) => Array.from({ length: 9 }, () => t);

describe('AI drivers', () => {
  it('uses the traits it is given, and draws the same ones from the same seed', () => {
    const given = createRace({
      seed: 5,
      difficulty: 'pro',
      fieldSize: 10,
      laps: 5,
      playerSlot: 6,
      aiTraits: all({ rating: 5, style: 'blocker' }),
    });
    const ai = given.cars.filter((c) => !c.isPlayer);
    expect(ai.every((c) => c.style === 'blocker' && c.rating === 5)).toBe(true);

    const cfg = { seed: 5, difficulty: 'pro', fieldSize: 40, laps: 5, playerSlot: 24 } as const;
    const a = createRace(cfg).cars.map((c) => `${c.style}${c.rating}`);
    expect(createRace(cfg).cars.map((c) => `${c.style}${c.rating}`)).toEqual(a);
    expect(new Set(a).size).toBeGreaterThan(4);
  });

  it('higher-rated drivers are quicker (in the turns: equal cars share a top speed)', () => {
    const race = (rating: number) =>
      createRace({
        seed: 9,
        difficulty: 'pro',
        fieldSize: 10,
        laps: 5,
        playerSlot: 6,
        aiTraits: all({ rating, style: 'clean' }),
      }).cars.filter((c) => !c.isPlayer);
    const slow = race(1);
    const fast = race(5);
    slow.forEach((c, i) => {
      expect(fast[i]?.pace).toBe(c.pace);
      expect(fast[i]?.skill).toBeGreaterThan(c.skill ?? 0);
    });
  });

  it('equal cars: an AI car tops out at your full-gas speed times its team car', () => {
    const cars = createRace({
      seed: 9,
      difficulty: 'legend',
      fieldSize: 3,
      laps: 5,
      playerSlot: 0,
      aiTraits: [
        { rating: 3, style: 'clean', car: 0 },
        { rating: 3, style: 'clean', car: 0.006 },
      ],
    }).cars;
    expect(cars[1]?.pace).toBeCloseTo(PLAYER.push);
    expect(cars[2]?.pace).toBeCloseTo(PLAYER.push * 1.006);
  });

  it('every roster driver has a rating in half stars and a style', () => {
    for (const d of DRIVERS) {
      expect(d.rating * 2).toBe(Math.round(d.rating * 2));
      expect(d.rating).toBeGreaterThanOrEqual(0.5);
      expect(d.rating).toBeLessThanOrEqual(5);
      expect(['clean', 'aggressive', 'blocker', 'rookie']).toContain(d.style);
    }
  });

  it('a blocker moves into your lane when you close in alongside on Pro, not on Rookie', () => {
    for (const difficulty of ['pro', 'rookie'] as const) {
      const race = green(
        createRace({
          seed: 1,
          difficulty,
          fieldSize: 2,
          laps: 5,
          playerSlot: 1,
          aiTraits: [{ rating: 3, style: 'blocker' }],
        }),
      );
      const P = playerCar(race);
      const B = race.cars.find((c) => !c.isPlayer);
      if (!B) throw new Error('no AI car');
      // Player one lane over and 25 units back, closing fast.
      P.lane = P.laneTarget = 0;
      B.lane = B.laneTarget = 1;
      B.cooldown = 0;
      P.s = B.s - 25;
      let blocked = false;
      for (let f = 0; f < 120 && !blocked; f++) {
        P.v = B.v + 10;
        P.s = B.s - 25;
        step(race);
        blocked = drainEvents(race).some((e) => e.type === 'block');
      }
      expect(blocked, difficulty).toBe(difficulty === 'pro');
    }
  });
});

describe('lapped cars', () => {
  function lapping() {
    const race = green(
      createRace({
        seed: 2,
        difficulty: 'pro',
        fieldSize: 2,
        laps: 10,
        playerSlot: 0,
        aiTraits: [{ rating: 3, style: 'aggressive' }],
      }),
    );
    const P = playerCar(race);
    const slow = race.cars.find((c) => !c.isPlayer);
    if (!slow) throw new Error('no AI car');
    // The AI car is a lap down, just in front of the player on the track.
    P.lane = P.laneTarget = 0;
    slow.lane = slow.laneTarget = 0;
    slow.s = P.s + CAR_LENGTH + 0.5 - race.track.length;
    slow.cooldown = 0;
    return { race, P, slow };
  }

  it('a car a lap down counts as the car ahead on the track, not behind', () => {
    const { race, P, slow } = lapping();
    expect(trackGap(race, P, slow)).toBeCloseTo(CAR_LENGTH + 0.5);
    expect(carAhead(race, P)[0]).toBe(slow);
    expect(position(race, P)).toBe(1);
  });

  it('moves over quickly for the car lapping it, even an aggressive driver', () => {
    const { race, slow } = lapping();
    for (let f = 0; f < 60; f++) step(race); // 1 s: an aggressive car on Pro waits 2.4 s
    expect(slow.laneTarget).not.toBe(0);
  });
});

describe('Legend grudges', () => {
  it('a car you dump holds a grudge on Legend and stops moving over for you', () => {
    const race = green(
      createRace({
        seed: 3,
        difficulty: 'legend',
        fieldSize: 2,
        laps: 5,
        playerSlot: 1,
        aiTraits: [{ rating: 3, style: 'clean' }],
      }),
    );
    const P = playerCar(race);
    const C = race.cars.find((c) => !c.isPlayer);
    if (!C) throw new Error('no AI car');
    P.lane = P.laneTarget = C.lane = C.laneTarget = 0;
    P.s = C.s - 4;
    P.v = C.v + 30;
    step(race);
    expect(drainEvents(race).some((e) => e.type === 'grudge' && e.carId === C.id)).toBe(true);
    expect(C.grudge).toBeGreaterThan(0);
    // Ride its bumper for 4 s: a clean driver would have moved over by now.
    for (let f = 0; f < 240; f++) {
      P.s = C.s - CAR_LENGTH - 1;
      step(race);
    }
    expect(C.laneTarget).toBe(0);
  });

  it('no grudges below Legend', () => {
    const race = green(
      createRace({ seed: 3, difficulty: 'pro', fieldSize: 2, laps: 5, playerSlot: 1 }),
    );
    const P = playerCar(race);
    const C = race.cars.find((c) => !c.isPlayer);
    if (!C) throw new Error('no AI car');
    P.lane = P.laneTarget = C.lane = C.laneTarget = 0;
    P.s = C.s - 4;
    P.v = C.v + 30;
    step(race);
    expect(C.grudge).toBe(0);
  });
});
