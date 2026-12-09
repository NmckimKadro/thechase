import { describe, it } from 'vitest';
import { TRACKS } from '../src/data/tracks';
import { runBotRace } from '../src/sim/bot';
import type { Difficulty } from '../src/sim/race';

/**
 * Each track at 20 cars over about the same distance (25 laps of the
 * intermediate), starting P13. Prints a table; per-track targets come with the
 * race length setting. Slow, so it only runs with TRACK_RACES set:
 * `npm run balance:tracks` (TRACK_IDS=a,b to narrow).
 */
const RACES = Number(process.env.TRACK_RACES ?? 0);
/** TRACK_IDS=crossroads,blue-ridge to run only those. */
const IDS = process.env.TRACK_IDS?.split(',');

describe.skipIf(!RACES)('balance by track', () => {
  for (const track of TRACKS.filter((t) => !IDS || IDS.includes(t.id))) {
    it(
      track.name,
      () => {
        const laps = Math.round(25000 / track.length);
        for (const difficulty of ['rookie', 'pro', 'legend'] as Difficulty[]) {
          let wins = 0;
          let sum = 0;
          let lap = 0;
          for (let i = 0; i < RACES; i++) {
            const r = runBotRace(
              { seed: 9000 + i, difficulty, fieldSize: 20, laps, playerSlot: 12, track },
              1500,
            );
            if (r.position === 1) wins++;
            sum += r.position;
            lap += r.race.stats.bestLap;
          }
          console.log(
            `${track.id} (${laps} laps) ${difficulty}: ${((wins / RACES) * 100).toFixed(1)}% wins, avg P${(sum / RACES).toFixed(2)}, best lap ${(lap / RACES).toFixed(2)}s (menu ${track.lapSeconds}s)`,
          );
        }
      },
      3_600_000,
    );
  }
});
