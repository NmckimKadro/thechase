/**
 * Skill probe: how much lap time driving skill is worth. A lone car laps a
 * track with no traffic, braking for each corner to aim at `limit + aim`
 * (units/s): negative aims brake early and roll in slow, positive ones push
 * past the limit. Prints the average timed lap per aim and difficulty.
 *
 *   npx vitest run tools/skill-probe          # PROBE_TRACKS=lone-pine,first-state to narrow
 */
import { describe, it } from 'vitest';
import {
  brakeDecel,
  cornerLimit,
  createRace,
  playerCar,
  setBrake,
  setPush,
  step,
  type Difficulty,
} from '../../src/sim';
import { distanceToCorner } from '../../src/sim/track';
import { SIM_DT } from '../../src/sim/tuning';
import { TRACKS } from '../../src/data/tracks';

const AIMS = [-4, -2, -1, 0, 0.6, 1, 2, 3];
const LAPS = 6;
const ids = (process.env.PROBE_TRACKS ?? 'lone-pine,first-state,windy-city,red-mesa').split(',');

function stopDistance(v: number, target: number): number {
  let d = 0;
  let held = 0;
  for (let i = 0; v > target && i < 400; i++) {
    v -= brakeDecel(held) * SIM_DT;
    held += SIM_DT;
    d += v * SIM_DT;
  }
  return d;
}

function lapTimes(trackId: string, difficulty: Difficulty, aim: number) {
  const track = TRACKS.find((t) => t.id === trackId)!;
  const race = createRace({ seed: 7, difficulty, fieldSize: 1, laps: LAPS, playerSlot: 0, track });
  const P = playerCar(race);
  const laps: number[] = [];
  let looses = 0;
  for (let t = 0; t < 600 && race.phase !== 'finished'; t += SIM_DT) {
    if (race.phase === 'countdown' && race.clock >= 2.7) setPush(race, true);
    if (race.phase === 'race' && !race.caution) {
      const toCorner = distanceToCorner(race.track, P.s);
      // The limit for the turn ahead: look it up a little way into it.
      const s0 = P.s;
      P.s += toCorner + 1;
      const limit = cornerLimit(race, P);
      P.s = s0;
      const want = limit + aim;
      const brake =
        toCorner > 0 &&
        (race.brake ? P.v > want + 0.2 : P.v > want + 0.5 && toCorner < stopDistance(P.v, want) + 3);
      setBrake(race, brake);
      setPush(race, !brake);
    }
    step(race);
    for (const e of race.events) {
      if (e.type === 'loose') looses++;
      if (e.type === 'lap' && race.stats.lastLapNo > 1) laps.push(race.stats.lastLap);
    }
    race.events = [];
  }
  const avg = laps.reduce((a, b) => a + b, 0) / Math.max(1, laps.length);
  return { avg, looses };
}

describe('skill probe', () => {
  it('prints lap time by brake aim', () => {
    const out: string[] = [];
    for (const id of ids) {
      for (const d of ['pro', 'legend'] as const) {
        const rows = AIMS.map((a) => lapTimes(id, d, a));
        const best = Math.min(...rows.map((r) => r.avg));
        out.push(
          `${id.padEnd(12)} ${d.padEnd(6)} ` +
            AIMS.map((a, i) => `${a >= 0 ? '+' : ''}${a}: ${rows[i]!.avg.toFixed(2)}${rows[i]!.looses ? `(${rows[i]!.looses}L)` : ''} [+${(rows[i]!.avg - best).toFixed(2)}]`).join('  '),
        );
      }
    }
    console.log('\n' + out.join('\n') + '\n');
  });
});
