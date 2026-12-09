/**
 * Setup probe: the bot at 20 cars on Pro from mid-pack (P10) and the back
 * (P18), with each setup from More low to More high, worked by a half-star
 * and a 5-star crew chief. The bot drives whichever lane its setup made
 * quickest through each turn. Prints win rate, average finish and best lap.
 *
 *   SETUP_RACES=20 npx vitest run tools/setup-probe --silent=false   # PROBE_TRACKS=windy-city,music-city
 */
import { describe, it } from 'vitest';
import { trackById } from '../../src/data/tracks';
import { chiefQuality, runBotRace } from '../../src/sim';

const RACES = Number(process.env.SETUP_RACES ?? 0);
const IDS = process.env.PROBE_TRACKS?.split(',') ?? ['windy-city', 'music-city'];

describe.skipIf(!RACES)('setup probe', () => {
  for (const id of IDS) {
    it(
      id,
      () => {
        const track = trackById(id);
        const laps = Math.round(15000 / track.length);
        const lines = [`${id} (${laps} laps, Pro, 20 cars)  slot  chief  setup  wins  avg P  best lap`];
        for (const slot of [9, 17]) {
          for (const stars of [0.5, 5]) {
            for (const step of [-2, -1, 0, 1, 2]) {
              if (step === 0 && stars === 5) continue;
              let wins = 0;
              let sum = 0;
              let lap = 0;
              for (let i = 0; i < RACES; i++) {
                const r = runBotRace(
                  {
                    seed: 7000 + i,
                    difficulty: 'pro',
                    fieldSize: 20,
                    laps,
                    playerSlot: slot,
                    track,
                    setup: { step, quality: chiefQuality(stars) },
                  },
                  1500,
                );
                if (r.position === 1) wins++;
                sum += r.position;
                lap += r.race.stats.bestLap;
              }
              lines.push(
                `  P${slot + 1}  ${String(stars).padStart(3)}  ${String(step).padStart(2)}  ${((wins / RACES) * 100).toFixed(0).padStart(3)}%  ${(sum / RACES).toFixed(1).padStart(5)}  ${(lap / RACES).toFixed(2)}`,
              );
            }
          }
        }
        console.log(lines.join('\n'));
      },
      3_600_000,
    );
  }
});
