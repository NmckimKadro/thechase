import { describe, expect, it } from 'vitest';
import {
  createRace,
  drainEvents,
  playerCar,
  runBotRace,
  runningOrder,
  setPush,
  shiftLane,
  step,
  type RaceEvent,
  type RaceState,
} from '../src/sim';
import { CAUTION, DAMAGE } from '../src/sim/tuning';

/** A Pro race on long enough green for a caution to be allowed. */
function racing(difficulty: 'rookie' | 'pro' | 'legend' = 'pro', seed = 3): RaceState {
  const race = createRace({ seed, difficulty, fieldSize: 12, laps: 20, playerSlot: 7 });
  while (race.clock < CAUTION.greenSeconds + 4 && !race.caution) step(race);
  return race;
}

/** The player dumps the car ahead in its lane: a spin, which brings out the yellow. */
function dumpCarAhead(race: RaceState): RaceEvent[] {
  const P = playerCar(race);
  const ahead = race.cars
    .filter((c) => !c.isPlayer && Math.abs(c.lane - P.lane) < 0.5)
    .sort((a, b) => a.s - b.s)
    .find((c) => c.s > P.s);
  if (!ahead) throw new Error('no car ahead in lane');
  P.s = ahead.s - 4;
  P.v = ahead.v + DAMAGE.dumpSpeed + 15;
  step(race);
  return drainEvents(race);
}

function runUntil(race: RaceState, done: (e: RaceEvent[]) => boolean, seconds = 120): RaceEvent[] {
  const all: RaceEvent[] = [];
  for (let t = 0; t < seconds * 60; t++) {
    step(race);
    const events = drainEvents(race);
    all.push(...events);
    if (done(events)) break;
  }
  return all;
}

describe('cautions', () => {
  it('a spin on Pro brings out the yellow', () => {
    const race = racing();
    if (race.caution) return; // a random incident got there first; covered below
    const events = dumpCarAhead(race);
    expect(events.some((e) => e.type === 'spin')).toBe(true);
    expect(events.some((e) => e.type === 'caution')).toBe(true);
    expect(race.caution).not.toBeNull();
    expect(race.stats.cautions).toBe(1);
  });

  it('never on Rookie', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = runBotRace(
        { seed, difficulty: 'rookie', fieldSize: 20, laps: 30, playerSlot: 15 },
        1000,
      );
      expect(r.race.stats.cautions).toBe(0);
    }
  }, 30_000);

  it('the field holds its order, closes up double file, then restarts at the zone', () => {
    const race = racing();
    if (!race.caution) dumpCarAhead(race);
    const c = race.caution;
    if (!c) throw new Error('no caution');
    const order = runningOrder(race).map((car) => car.id);
    const events = runUntil(race, (e) => e.some((x) => x.type === 'green'));
    // Nobody gained or lost a spot under yellow.
    expect(runningOrder(race).map((car) => car.id)).toEqual(order);
    const iOneToGo = events.findIndex((e) => e.type === 'one-to-go');
    const iGreen = events.findIndex((e) => e.type === 'green' && e.restart);
    expect(iOneToGo).toBeGreaterThanOrEqual(0);
    expect(iGreen).toBeGreaterThan(iOneToGo);
    expect(race.caution).toBeNull();
    // Lined up two by two, inside then outside, close behind the leader.
    const leader = race.cars[c.order[0] ?? 0];
    if (!leader) throw new Error('no leader');
    c.order.forEach((id, i) => {
      const car = race.cars[id];
      if (!car) throw new Error('missing car');
      expect(car.laneTarget).toBe(i % 2);
      const behind = leader.s - car.s;
      const slot = Math.floor(i / 2) * CAUTION.rowGap + (i % 2) * CAUTION.stagger;
      expect(Math.abs(behind - slot)).toBeLessThan(CAUTION.formedWithin);
    });
    // The leader is in the restart zone, just short of the line.
    const into = (leader.s - race.track.startLine) % race.track.length;
    expect(race.track.length - into).toBeLessThan(40);
  });

  it('under yellow the lane buttons pick inside or outside for the restart', () => {
    const race = racing();
    if (!race.caution) dumpCarAhead(race);
    const c = race.caution;
    if (!c) throw new Error('no caution');
    const P = playerCar(race);
    const i = c.order.indexOf(P.id);
    const want: 0 | 1 = i % 2 === 0 ? 1 : 0;
    shiftLane(race, want === 0 ? -1 : 1);
    expect(drainEvents(race)).toContainEqual({ type: 'choose', lane: want, locked: false });
    expect(c.lanes[i]).toBe(want);
    expect(c.order.indexOf(P.id)).toBe(i); // same position
    runUntil(race, (e) => e.some((x) => x.type === 'green'));
    expect(P.laneTarget).toBe(want);
  });

  it('Gas pressed late before the restart is a perfect launch', () => {
    const race = racing();
    if (!race.caution) dumpCarAhead(race);
    setPush(race, false);
    const events = runUntil(race, (e) => {
      const c = race.caution;
      const leader = c && race.cars[c.order[0] ?? 0];
      if (c && leader && c.oneToGo && c.restartAt - leader.s < 5) setPush(race, true);
      return e.some((x) => x.type === 'green');
    });
    expect(events).toContainEqual({ type: 'launch', result: 'perfect' });
    expect(race.player.boost).toBeGreaterThan(0);
  });

  it('happens about once or twice in a 10-minute Pro race, the same way for the same seed', () => {
    let total = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const cfg = { seed, difficulty: 'pro' as const, fieldSize: 20, laps: 53, playerSlot: 15 };
      const a = runBotRace(cfg, 2000);
      const b = runBotRace(cfg, 2000);
      expect(b.race.stats.cautions).toBe(a.race.stats.cautions);
      expect(b.position).toBe(a.position);
      total += a.race.stats.cautions;
    }
    expect(total / 12).toBeGreaterThan(0.5);
    expect(total / 12).toBeLessThan(2.5);
  }, 60_000);
});

describe('cautions by difficulty', () => {
  it('Legend has far fewer random incidents than Pro', () => {
    expect(CAUTION.incidentRate.legend).toBeLessThan(CAUTION.incidentRate.pro / 2);
  });
});
