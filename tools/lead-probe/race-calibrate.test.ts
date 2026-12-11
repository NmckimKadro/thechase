/**
 * Race calibration, second pass: the bot from P13 of 20 on Pro over each
 * track (25,000 units), and its average finish. Prints JSON {id: avgP} for
 * tools/lead-probe/adjust.mjs to even the tracks out.
 *
 *   RACECAL=1 RACECAL_N=10 PROBE_TRACKS=a,b npx vitest run tools/lead-probe/race-calibrate --silent=false
 */
import { describe, it } from 'vitest';
import { trackById } from '../../src/data/tracks';
import { PROTOTYPE_OVAL, runBotRace, type Difficulty } from '../../src/sim';

const ON = Boolean(process.env.RACECAL);
const N = Number(process.env.RACECAL_N ?? 10);
const IDS = process.env.PROBE_TRACKS?.split(',') ?? [];
const DIFF = (process.env.RACECAL_DIFF ?? 'pro') as Difficulty;

describe.skipIf(!ON)('race calibration', () => {
  it('finishes', () => {
    const out: Record<string, number> = {};
    for (const id of IDS) {
      const track = id === 'prototype' ? PROTOTYPE_OVAL : trackById(id);
      const laps = Math.round(25000 / track.length);
      let sum = 0;
      for (let i = 0; i < N; i++) {
        sum += runBotRace(
          { seed: 7000 + i, difficulty: DIFF, fieldSize: 20, laps, playerSlot: 12, track },
          1500,
        ).position;
      }
      out[id] = sum / N;
    }
    console.log(`RACECAL ${JSON.stringify(out)}`);
  }, 3_600_000);
});
