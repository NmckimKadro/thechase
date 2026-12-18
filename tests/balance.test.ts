import { describe, expect, it } from 'vitest';
import { fieldConfig, runRace, TEST_DRIVER_SKILL } from '../src/chase/plan';
import { trackById } from '../src/data/tracks';
import type { Difficulty } from '../src/sim';

/**
 * Balance test: the test driver (the AI in your car, at TEST_DRIVER_SKILL)
 * races 5 laps of Sunflower from 7th of 10 on a fixed set of seeds per
 * difficulty. It isn't a person, so the numbers measure the difficulties
 * against each other, not a player's win rate. Numbers are in docs/TUNING.md.
 * `npm run balance` prints the table over more races (BALANCE_RACES).
 */

const RACES = Number(process.env.BALANCE_RACES ?? 40);
const SEEDS = Array.from({ length: RACES }, (_, i) => 1000 + i);
const SCENARIO = { fieldSize: 10, laps: 5, playerSlot: 6, track: trackById('lone-pine') } as const;

interface Summary {
  winRate: number;
  avgFinish: number;
  dist: Record<number, number>;
}

function run(difficulty: Difficulty): Summary {
  const dist: Record<number, number> = {};
  let sum = 0;
  for (const seed of SEEDS) {
    const p = runRace(fieldConfig({ seed, difficulty, ...SCENARIO })).result.position;
    dist[p] = (dist[p] ?? 0) + 1;
    sum += p;
  }
  return { winRate: (dist[1] ?? 0) / RACES, avgFinish: sum / RACES, dist };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

describe(`balance: ${RACES} seeded races per difficulty`, { timeout: 600_000 }, () => {
  const r = { rookie: run('rookie'), pro: run('pro'), legend: run('legend') };

  it('prints the balance table', () => {
    const rows = (['rookie', 'pro', 'legend'] as const).map(
      (d) =>
        `${d.padEnd(7)} wins ${pct(r[d].winRate).padStart(6)}  avg P${r[d].avgFinish.toFixed(2)}  ${JSON.stringify(r[d].dist)}`,
    );
    console.log(
      `\nBalance: test driver at ${TEST_DRIVER_SKILL}, 7th of 10, 5 laps of Sunflower (${RACES} races each)\n${rows.join('\n')}\n`,
    );
  });

  it('each difficulty is harder than the one below', () => {
    expect(r.rookie.avgFinish).toBeLessThan(r.pro.avgFinish);
    expect(r.pro.avgFinish).toBeLessThan(r.legend.avgFinish);
    expect(r.rookie.winRate).toBeGreaterThan(r.legend.winRate);
  });

  it('Rookie can be won from mid-pack, and Legend is hard', () => {
    expect(r.rookie.winRate).toBeGreaterThanOrEqual(0.15);
    expect(r.rookie.avgFinish).toBeLessThanOrEqual(4);
    expect(r.legend.avgFinish).toBeGreaterThanOrEqual(6);
  });
});
