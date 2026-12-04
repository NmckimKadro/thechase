import { describe, expect, it } from 'vitest';
import {
  createRace,
  createRng,
  drainEvents,
  nextFloat,
  playerCar,
  position,
  setPush,
  shiftLane,
  step,
  type Difficulty,
} from '../src/sim';
import { loadPrototype } from './prototype-loader';

// The port must race exactly like the prototype. Both get the same random numbers
// and the same scripted inputs, and every car must match on every frame.

const DT = 1 / 60;

function scriptedRun(seed: number, difficulty: Difficulty) {
  const protoRng = createRng(0);
  const proto = loadPrototype(() => nextFloat(protoRng));
  // Loading the prototype already built a grid; reseed so start() draws the same numbers.
  Object.assign(protoRng, createRng(seed));
  proto.setDifficulty(difficulty);
  proto.start();

  const race = createRace({ seed, difficulty, fieldSize: 10, laps: 5, playerSlot: 6 });
  expect(race.rng.state).toBe(protoRng.state);

  const driver = createRng(seed ^ 0x5eed);
  let frames = 0;
  while (proto.state() !== 'done' && frames < 60 * 200) {
    const r = nextFloat(driver);
    if (frames === 140) {
      proto.pushDown();
      setPush(race, true);
    } else if (r < 0.006) {
      proto.pushUp();
      setPush(race, false);
    } else if (r < 0.03) {
      proto.pushDown();
      setPush(race, true);
    } else if (r < 0.045) {
      proto.shift(-1);
      shiftLane(race, -1);
    } else if (r < 0.06) {
      proto.shift(1);
      shiftLane(race, 1);
    }
    proto.update(DT);
    step(race, DT);
    frames++;

    const pc = proto.cars();
    for (let i = 0; i < pc.length; i++) {
      const a = pc[i];
      const b = race.cars[i];
      if (!a || !b) throw new Error('car count differs');
      if (a.s !== b.s || a.lane !== b.lane || a.lt !== b.laneTarget || a.v !== b.v) {
        throw new Error(
          `seed ${seed} ${difficulty}: car ${i} differs at frame ${frames}: ` +
            JSON.stringify({
              proto: [a.s, a.lane, a.lt, a.v],
              port: [b.s, b.lane, b.laneTarget, b.v],
            }),
        );
      }
    }
    const pp = proto.player();
    expect(race.player.tire).toBe(pp.tire);
    expect(race.player.meter).toBe(pp.meter);
    expect(race.rng.state).toBe(protoRng.state);
  }
  drainEvents(race);
  return {
    frames,
    protoState: proto.state(),
    simPhase: race.phase,
    protoRank: proto.rank(proto.player()),
    simRank: position(race, playerCar(race)),
    protoStats: proto.stats(),
    simStats: race.stats,
  };
}

describe('sim port matches the prototype', () => {
  for (const difficulty of ['rookie', 'pro'] as const) {
    for (const seed of [1, 2, 3, 42, 2026]) {
      it(`${difficulty}, seed ${seed}: identical race frame by frame`, () => {
        const r = scriptedRun(seed, difficulty);
        expect(r.protoState).toBe('done');
        expect(r.simPhase).toBe('finished');
        expect(r.simRank).toBe(r.protoRank);
        expect(r.simStats.slingshots).toBe(r.protoStats.sl);
        expect(r.simStats.contacts).toBe(r.protoStats.hit);
      });
    }
  }
});
