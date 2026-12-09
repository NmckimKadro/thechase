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

  it('skips the caution laps and lines the field up double file, odds inside', () => {
    const race = racing();
    const P = playerCar(race);
    const L = race.track.length;
    const lapBefore = Math.floor((runningOrder(race)[0]?.s ?? 0) / L);
    if (!race.caution) dumpCarAhead(race);
    const c = race.caution;
    if (!c) throw new Error('no caution');
    // Lined up in running order, two by two: odd spots inside, even outside.
    const order = runningOrder(race).map((car) => car.id);
    expect(order).toEqual(c.order);
    c.order.forEach((id, i) => {
      const car = race.cars[id];
      if (!car) throw new Error('missing car');
      expect(car.lane).toBe(i % 2);
      expect(car.laneTarget).toBe(i % 2);
    });
    // The leader jumped ahead by the caution laps.
    const leader = race.cars[c.order[0] ?? 0];
    if (!leader) throw new Error('no leader');
    expect(Math.floor(leader.s / L) - lapBefore).toBeGreaterThanOrEqual(CAUTION.laps - 1);
    // The lane buttons can't change your spot.
    const lane = P.laneTarget;
    shiftLane(race, lane === 0 ? 1 : -1);
    expect(P.laneTarget).toBe(lane);
    // Then a countdown and the green, with nobody passing before it.
    const events = runUntil(race, (e) => e.some((x) => x.type === 'green'), 10);
    const counts = events.filter((e) => e.type === 'countdown').map((e) => (e as { n: number }).n);
    expect(counts).toEqual([3, 2, 1]);
    expect(events).toContainEqual({ type: 'green', restart: true });
    expect(race.caution).toBeNull();
    expect(runningOrder(race).map((car) => car.id)).toEqual(c.order);
    // Green drops just short of the line, like the start.
    const into = (leader.s - race.track.startLine) % L;
    expect(L - into).toBeLessThan(20);
  });

  it('keeps the field on the lead lap: nobody is put a lap down by the leader moving first', () => {
    // A seed with no random incident before the dump, so the yellow is ours.
    const race = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((seed) => racing('pro', seed))
      .find((r) => !r.caution);
    if (!race) throw new Error('every seed had an incident');
    const L = race.track.length;
    // One car really is a lap down: it has to stay one lap down.
    const last = runningOrder(race)
      .filter((car) => !car.isPlayer)
      .at(-1);
    if (!last) throw new Error('no lapped car');
    last.s -= L;
    dumpCarAhead(race);
    const c = race.caution;
    if (!c) throw new Error('no caution');
    const leader = race.cars[c.order[0] ?? 0];
    if (!leader) throw new Error('no leader');
    const lapsDown = c.order.map((id) => Math.floor((leader.s - (race.cars[id]?.s ?? 0)) / L));
    expect(lapsDown.slice(0, -1).every((n) => n === 0)).toBe(true);
    expect(lapsDown.at(-1)).toBe(1);
  });

  it('a caution in a 24-car race leaves no car a lap ahead of the field (seed 14)', () => {
    let worst = 0;
    runBotRace(
      { seed: 14, difficulty: 'pro', fieldSize: 24, laps: 11, playerSlot: 15 },
      300,
      (race) => {
        if (!race.caution) return;
        const [a, b] = runningOrder(race);
        if (a && b) worst = Math.max(worst, (a.s - b.s) / race.track.length);
      },
    );
    expect(worst).toBeGreaterThan(0); // a caution came out
    expect(worst).toBeLessThan(0.1);
  }, 30_000);

  it('Gas pressed late before the restart is a perfect launch', () => {
    const race = racing();
    if (!race.caution) dumpCarAhead(race);
    setPush(race, false);
    const events = runUntil(race, (e) => {
      const c = race.caution;
      if (c && c.greenAt - race.clock < 0.25) setPush(race, true);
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
  it('Legend has cautions as often as Pro, like a normal race', () => {
    expect(CAUTION.incidentRate.legend).toBe(CAUTION.incidentRate.pro);
  });
});
