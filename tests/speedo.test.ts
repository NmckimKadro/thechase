import { describe, expect, it } from 'vitest';
import { createRace, playerCar, step, tuning, turnLimit } from '../src/sim';
import { speedoReading } from '../src/ui/speedo';

function green() {
  const race = createRace({ seed: 5, difficulty: 'pro', fieldSize: 10, laps: 5, playerSlot: 6 });
  while (race.phase === 'countdown') step(race);
  return race;
}

describe('speedometer', () => {
  it('shows no turn mark on a straight far from the turn', () => {
    const race = green();
    const P = playerCar(race);
    P.s = race.track.length * 3 + 5; // just past the start of the front straight
    P.v = tuning.BASE_SPEED * 0.6;
    const r = speedoReading(race);
    expect(r.mark).toBeNull();
    expect(r.state).toBe('none');
    expect(r.mph).toBeGreaterThan(0);
  });

  it('marks the turn speed for your lane as the turn comes up, and warns when too fast', () => {
    const race = green();
    const P = playerCar(race);
    const { straight } = race.track;
    P.s = race.track.length * 3 + straight - 20; // 20 units before turn 1
    // Before the turn the mark is what a good swoop into it carries.
    const limit = turnLimit(race, { ...P, s: P.s + 21 }, 1);
    P.v = limit - 2;
    const ok = speedoReading(race);
    expect(ok.state).toBe('ok');
    expect(ok.mark).not.toBeNull();
    expect(ok.label).toContain(String(ok.markMph));
    P.v = limit + tuning.CORNER_FEEL.pro.margin + 3;
    const over = speedoReading(race);
    expect(over.state).toBe('over');
    expect(over.label).toBe('Lift for the turn');
    expect(over.fill).toBeGreaterThan(over.mark ?? 1);
  });

  it('a higher lane carries more speed, so its mark sits further along', () => {
    const race = green();
    const P = playerCar(race);
    P.s = race.track.length * 3 + race.track.straight - 20;
    P.lane = P.laneTarget = 0;
    const low = speedoReading(race).mark ?? 0;
    P.lane = P.laneTarget = 2;
    const high = speedoReading(race).mark ?? 0;
    expect(high).toBeGreaterThan(low);
  });
});
