import { describe, it } from 'vitest';
import { CAR_CLASSES, classTrack } from '../src/data/car-class';
import { QUICK_RACE_TRACKS } from '../src/data/tracks';
import { runBotRace } from '../src/sim/bot';
import type { Difficulty } from '../src/sim/race';

/**
 * Each car class on the three quick-race tracks (one of each kind) at 20 cars
 * over about the same distance, starting P13. Prints a table. Slow, so it only
 * runs with CLASS_RACES set: `npm run balance:classes`.
 */
const RACES = Number(process.env.CLASS_RACES ?? 0);

describe.skipIf(!RACES)('balance by car class', () => {
  for (const cls of Object.values(CAR_CLASSES)) {
    it(
      cls.id,
      () => {
        for (const difficulty of ['pro', 'legend'] as Difficulty[]) {
          const cells: string[] = [];
          for (const base of QUICK_RACE_TRACKS) {
            const track = classTrack(base, cls);
            const laps = Math.round(25000 / track.length);
            let wins = 0;
            let sum = 0;
            for (let i = 0; i < RACES; i++) {
              const r = runBotRace(
                { seed: 9000 + i, difficulty, fieldSize: 20, laps, playerSlot: 12, track },
                1500,
              );
              if (r.position === 1) wins++;
              sum += r.position;
            }
            cells.push(
              `${base.id} ${((wins / RACES) * 100).toFixed(0)}% P${(sum / RACES).toFixed(1)}`,
            );
          }
          console.log(`class ${cls.id} ${difficulty}: ${cells.join(' | ')}`);
        }
      },
      3_600_000,
    );
  }
});
