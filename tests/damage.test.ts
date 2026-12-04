import { describe, expect, it } from 'vitest';
import { createRace, damageFor, drainEvents, playerCar, step, type RaceState } from '../src/sim';
import { DAMAGE } from '../src/sim/tuning';

function greenRace(difficulty: 'rookie' | 'pro' | 'legend'): RaceState {
  const race = createRace({ seed: 3, difficulty, fieldSize: 10, laps: 5, playerSlot: 6 });
  while (race.phase === 'countdown') step(race);
  drainEvents(race);
  return race;
}

/** Puts the player right on the bumper of the car ahead in its lane, much faster. */
function setUpDump(race: RaceState, closing: number) {
  const P = playerCar(race);
  const ahead = race.cars
    .filter((c) => !c.isPlayer && Math.round(c.lane) === Math.round(P.lane) && c.s > P.s)
    .sort((a, b) => a.s - b.s)[0];
  if (!ahead) throw new Error('no car ahead in lane');
  P.s = ahead.s - 4;
  P.v = ahead.v + closing;
  return ahead;
}

describe('contact and damage', () => {
  it('a hard hit from behind is a dump: damage, a spin for the car hit on Pro', () => {
    const race = greenRace('pro');
    const hit = setUpDump(race, DAMAGE.dumpSpeed + 15);
    step(race);
    const events = drainEvents(race);
    expect(events.some((e) => e.type === 'contact' && e.kind === 'dump')).toBe(true);
    expect(events.some((e) => e.type === 'spin' && e.carId === hit.id)).toBe(true);
    expect(race.player.damage).toBeGreaterThan(0);
  });

  it('a gentle bump does no damage', () => {
    const race = greenRace('pro');
    setUpDump(race, DAMAGE.dumpSpeed - 5);
    step(race);
    expect(drainEvents(race).some((e) => e.type === 'contact')).toBe(false);
    expect(race.player.damage).toBe(0);
  });

  it('damage is cosmetic on Rookie, slows the car on Pro, and can end the race on Legend', () => {
    expect(damageFor('rookie').aero).toBe(0);
    expect(damageFor('pro').aero).toBeGreaterThan(0);
    expect(damageFor('legend').aero).toBeGreaterThan(damageFor('pro').aero);
    expect(damageFor('pro').canEndRace).toBe(false);

    const race = greenRace('legend');
    race.player.damage = 99;
    setUpDump(race, DAMAGE.dumpSpeed + 15);
    step(race);
    expect(race.player.out).toBe(true);
    expect(race.phase).toBe('finished');
    const fin = drainEvents(race).find((e) => e.type === 'finished');
    expect(fin).toMatchObject({ out: true, position: race.cars.length });
  });

  it('a new race starts with no damage', () => {
    expect(greenRace('legend').player.damage).toBe(0);
  });
});
