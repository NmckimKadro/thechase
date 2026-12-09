/**
 * Swoop probe: lap time for a lone car on each track, driven three ways: the
 * bot's swoop (wall on the straights, dive at turn-in, drift up on exit),
 * the old way (brake for every turn in the groove, no swoop), and flat out in
 * one lane without touching the brake. Prints the best lap and the share of
 * laps spent loose for each, by difficulty.
 *
 *   npx vitest run tools/swoop-probe --silent=false   # PROBE_TRACKS=crossroads,lone-pine to narrow
 */
import { describe, it } from 'vitest';
import {
  createRace,
  playerCar,
  runBotRace,
  setBrake,
  setPush,
  step,
  type Difficulty,
  type RaceState,
} from '../../src/sim';
import { TRACKS } from '../../src/data/tracks';
import { SIM_DT } from '../../src/sim/tuning';

const LAPS = 6;
const ids = process.env.PROBE_TRACKS?.split(',');
const DIFFS: Difficulty[] = ['pro', 'legend'];

function flatOut(track: (typeof TRACKS)[number], difficulty: Difficulty, lane: number): RaceState {
  const race = createRace({ seed: 7, difficulty, fieldSize: 1, laps: LAPS, playerSlot: 0, track });
  const P = playerCar(race);
  let set = false;
  for (let t = 0; t < 600 && race.phase !== 'finished'; t += SIM_DT) {
    if (race.phase === 'countdown' && race.clock >= 2.7) setPush(race, true);
    // Into the lane at the green, then hold it (a slide can still push the car up).
    if (race.phase === 'race' && !set) {
      set = true;
      P.laneTarget = lane;
    }
    step(race);
    race.events = [];
  }
  return race;
}

const fmt = (r: RaceState) => (r.stats.bestLap ?? 0).toFixed(2).padStart(6);

describe('swoop probe', () => {
  it('prints lap times', () => {
    const lines: string[] = ['track            diff    swoop   brake  flat-low flat-top'];
    for (const track of TRACKS) {
      if (ids && !ids.includes(track.id)) continue;
      if (track.push > 0) continue;
      for (const difficulty of DIFFS) {
        const cfg = { seed: 7, difficulty, fieldSize: 1, laps: LAPS, playerSlot: 0, track };
        const swoop = runBotRace(cfg, 600).race;
        const brake = runBotRace(cfg, 600, undefined, { noSwoop: true }).race;
        const low = flatOut(track, difficulty, 0);
        const top = flatOut(track, difficulty, track.lanes - 1);
        lines.push(
          `${track.id.padEnd(16)} ${difficulty.padEnd(7)} ${fmt(swoop)} ${fmt(brake)} ${fmt(low)}   ${fmt(top)}`,
        );
      }
    }
    console.log(lines.join('\n'));
  });
});
