import { describe, expect, it } from 'vitest';
import { trackById } from '../data/tracks';
import {
  createSteerRace,
  drainSteerEvents,
  lapTimes,
  progress,
  stepSteer,
  STEER,
  type Assist,
  type SteerRace,
} from './model';
import { at } from '../render/world';

const TRACKS = ['lone-pine', 'cedar-hollow', 'blue-ridge', 'bayshore'];

/** A plain human-like driver: hold a line with the thumb, brake for the turn ahead. */
function humanDrive(race: SteerRace, line: number, brakeShare: number) {
  const p = race.player;
  const target = line * race.edge;
  const assist = race.assist === 'full' ? 1 : race.assist === 'half' ? 0.6 : 0;
  const k = at(race.world, p.s).k;
  // Steering: what the assist doesn't do, plus a pull toward the line.
  const need = ((1 - assist) * k * p.v * p.v) / (race.grip * STEER.steerReach);
  const steer = need + (p.lat - target) * 0.04 + p.th * 2 - p.slip * 1.5;
  let brake = 0;
  for (let d = 10; d < 240; d += 10) {
    const kk = at(race.world, p.s + d).k;
    if (kk > 1e-4) {
      const lim = Math.sqrt((race.grip * brakeShare) / kk);
      if (p.v > lim + d * 0.25) brake = 1;
    }
  }
  p.input = { steer: Math.max(-1, Math.min(1, steer)), gas: brake ? 0 : 1, brake };
}

function run(id: string, assist: Assist, setup = 0) {
  const race = createSteerRace({
    track: trackById(id),
    seed: 11,
    field: 12,
    laps: 4,
    playerSlot: 7,
    setup,
    assist,
  });
  const events: Record<string, number> = {};
  while (race.phase !== 'done' && race.tick < 60 * 300) {
    if (race.phase === 'race') humanDrive(race, -0.3, 0.97);
    stepSteer(race);
    for (const e of drainSteerEvents(race)) events[e.kind] = (events[e.kind] ?? 0) + 1;
  }
  return { race, events };
}

describe('free steering test', () => {
  for (const id of TRACKS) {
    it(`${id}: the field and a human-like driver finish cleanly`, () => {
      const { race } = run(id, 'full');
      expect(race.phase).toBe('done');
      // Every AI car keeps going: at least three laps done when the player finishes.
      for (const c of race.cars) expect(progress(race, c)).toBeGreaterThan(race.world.length * 3);
      const mine = Math.min(...lapTimes(race, race.player));
      const best = Math.min(...race.cars.flatMap((c) => lapTimes(race, c)));
      // Plain driving is near the field's pace, not miles off or miles ahead.
      expect(mine / best).toBeGreaterThan(0.95);
      expect(mine / best).toBeLessThan(1.08);
    });
  }

  it('real steering (assist off) still gets round Sunflower', () => {
    const { race } = run('lone-pine', 'off');
    expect(race.phase).toBe('done');
  });

  it('a loose car braking hard into the turn slides', () => {
    const race = createSteerRace({
      track: trackById('lone-pine'),
      seed: 3,
      field: 1,
      laps: 2,
      playerSlot: 0,
      setup: 2,
      assist: 'full',
    });
    let loose = 0;
    while (race.phase !== 'done' && race.tick < 60 * 60) {
      if (race.phase === 'race') {
        humanDrive(race, 0, 1.02);
        const k = at(race.world, race.player.s).k;
        // Stab the brake mid-turn.
        if (k > 0.0045 && race.player.v > 60) race.player.input = { steer: 0, gas: 0, brake: 1 };
      }
      stepSteer(race);
      for (const e of drainSteerEvents(race)) if (e.kind === 'loose' || e.kind === 'spin') loose++;
    }
    expect(loose).toBeGreaterThan(0);
  });
});
