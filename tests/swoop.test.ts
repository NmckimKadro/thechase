import { describe, expect, it } from 'vitest';
import {
  createRace,
  distanceToCorner,
  drainEvents,
  inCorner,
  playerCar,
  setPush,
  shiftLane,
  step,
  swoopShare,
  turnLimit,
  turnProgress,
  type RaceEvent,
  type RaceState,
} from '../src/sim';
import { trackById } from '../src/data/tracks';
import { BASE_SPEED, PLAYER } from '../src/sim/tuning';
/**
 * The player alone, flat out, `before` units before turn 1 in `lane`. A banked
 * intermediate: since the brake came back (Dec 11) the flat ones (Crossroads,
 * where these were written) want a lift, so a dive from the wall goes loose.
 */
/** The player alone, flat out, `before` units before turn 1 in `lane`. */
function approach(before: number, lane: number, trackId = 'harbor-lights'): RaceState {
  const race = createRace({
    seed: 1,
    difficulty: 'pro',
    fieldSize: 1,
    laps: 5,
    playerSlot: 0,
    track: trackById(trackId),
  });
  while (race.phase === 'countdown') step(race);
  drainEvents(race);
  race.launched = true;
  const P = playerCar(race);
  P.lane = P.laneTarget = lane;
  P.s += distanceToCorner(race.track, P.s) - before;
  P.v = BASE_SPEED * PLAYER.push;
  setPush(race, true);
  return race;
}

/**
 * Flat out through turn 1: drop `dive` lanes when `diveAt` seconds from the
 * turn (negative before it), and climb `rise` lanes when `riseAt` of the way
 * through. Returns the events, and the distance covered.
 */
function drive(
  race: RaceState,
  opts: { dive?: number; diveAt?: number; rise?: number; riseAt?: number; frames?: number } = {},
): RaceEvent[] {
  const P = playerCar(race);
  const events: RaceEvent[] = [];
  let dived = false;
  let rose = false;
  for (let f = 0; f < (opts.frames ?? 200); f++) {
    const t = inCorner(race.track, P.s) ? 0 : -distanceToCorner(race.track, P.s) / P.v;
    if (!dived && opts.dive && t >= (opts.diveAt ?? -0.6) && !inCorner(race.track, P.s)) {
      for (let i = 0; i < opts.dive; i++) shiftLane(race, -1);
      dived = true;
    }
    if (opts.dive && !dived && inCorner(race.track, P.s) && (opts.diveAt ?? 0) >= 0) {
      for (let i = 0; i < opts.dive; i++) shiftLane(race, -1);
      dived = true;
    }
    if (!rose && opts.rise && turnProgress(race.track, P.s) >= (opts.riseAt ?? 0.5)) {
      for (let i = 0; i < opts.rise; i++) shiftLane(race, 1);
      rose = true;
    }
    step(race);
    events.push(...drainEvents(race));
  }
  return events;
}

describe('the swoop', () => {
  it('a dive from the wall at turn-in carries more speed than sitting in the bottom lane', () => {
    const top = approach(120, 2);
    const ev = drive(top, { dive: 2, diveAt: -0.6, frames: 90 });
    const low = approach(120, 0);
    const evLow = drive(low, { frames: 90 });
    expect(top.swoop?.dive ?? 0).toBeGreaterThanOrEqual(1);
    expect(ev.some((e) => e.type === 'loose')).toBe(false);
    expect(evLow.some((e) => e.type === 'loose')).toBe(true);
    expect(playerCar(top).s).toBeGreaterThan(playerCar(low).s);
  });

  it('a dive in the middle of the turn counts for little', () => {
    const late = approach(120, 2);
    let frames = 0;
    const P = playerCar(late);
    while (turnProgress(late.track, P.s) < 0.4 && frames++ < 300) step(late);
    shiftLane(late, -1);
    for (let i = 0; i < 30; i++) step(late);
    expect(late.swoop?.dive ?? 0).toBe(0);
  });

  it('drifting up on the way out keeps the arc; holding the bottom lets it fade', () => {
    const drift = approach(120, 2);
    drive(drift, { dive: 2, diveAt: -0.6, rise: 1, riseAt: 0.45, frames: 400 });
    const hold = approach(120, 2);
    drive(hold, { dive: 2, diveAt: -0.6, frames: 400 });
    expect(playerCar(drift).s).toBeGreaterThan(playerCar(hold).s);
  });

  it('the arc lifts the limit, and the groove stays the fast lane', () => {
    const race = approach(0, 0);
    const P = playerCar(race);
    P.s += 2;
    const plain = turnLimit(race, P, 0);
    const full = turnLimit(race, P, 1);
    expect(full).toBeGreaterThan(plain);
    expect(full).toBeLessThanOrEqual(BASE_SPEED * PLAYER.push + 0.01);
  });

  it('the wall is a little faster down the straights at Crossroads, not at Sunflower', () => {
    const run = (trackId: string, lane: number) => {
      const race = approach(150, lane, trackId);
      for (let i = 0; i < 40; i++) step(race);
      return playerCar(race).v;
    };
    expect(run('crossroads', 2)).toBeGreaterThan(run('crossroads', 0));
    expect(run('lone-pine', 2)).toBeCloseTo(run('lone-pine', 0), 5);
  });

  it('superspeedways have no swoop: it is all drafting', () => {
    const race = approach(0, 3, 'bayshore');
    const P = playerCar(race);
    P.s += 5;
    race.swoop = { dive: 1, rise: 0, t: 0.1 };
    expect(swoopShare(race)).toBe(0);
    expect(turnLimit(race, P, 1)).toBe(turnLimit(race, P, 0));
    expect(race.track.straightGroove).toBeUndefined();
  });
});
