import { describe, expect, it } from 'vitest';
import { runBotRace } from '../src/sim/bot';
import type { Difficulty } from '../src/sim/race';

/**
 * Full races (25 laps) at 20 and 40 cars, starting 60% of the way back. These
 * take minutes, so they only run with FULL_RACES set: `npm run balance:full`.
 * Targets are in docs/TUNING.md.
 */
const RACES = Number(process.env.FULL_RACES ?? 0);
const LAPS = 25;

// Equal cars (Dec 11, Nolan): AI cars share your top speed and Legend's are
// sharp, so coming through the field to win is rare on Legend and in 40 cars.
const TARGETS: Record<20 | 40, Record<Difficulty, [number, number]>> = {
  20: { rookie: [85, 100], pro: [20, 40], legend: [0, 10] },
  40: { rookie: [75, 100], pro: [0, 15], legend: [0, 3] },
};

describe.skipIf(!RACES)('full-race balance', () => {
  for (const field of [20, 40] as const) {
    for (const difficulty of ['rookie', 'pro', 'legend'] as Difficulty[]) {
      it(`${field} cars, ${difficulty}`, () => {
        let wins = 0;
        let sum = 0;
        let top5 = 0;
        for (let i = 0; i < RACES; i++) {
          const r = runBotRace(
            {
              seed: 5000 + i,
              difficulty,
              fieldSize: field,
              laps: LAPS,
              playerSlot: Math.round(field * 0.6),
            },
            1200,
          );
          expect(r.finished).toBe(true);
          if (r.position === 1) wins++;
          if (r.position <= 5) top5++;
          sum += r.position;
        }
        const winPct = (wins / RACES) * 100;
        console.log(
          `full ${field} ${difficulty}: ${winPct.toFixed(1)}% wins, ${((top5 / RACES) * 100).toFixed(1)}% top 5, avg P${(sum / RACES).toFixed(2)}`,
        );
        const [lo, hi] = TARGETS[field][difficulty];
        expect(winPct).toBeGreaterThanOrEqual(lo);
        expect(winPct).toBeLessThanOrEqual(hi);
      }, 1_200_000);
    }
  }
});
