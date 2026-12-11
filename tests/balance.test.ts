import { describe, expect, it } from 'vitest';
import { runBotRace, type Difficulty } from '../src/sim';

/**
 * Balance test: the bot races the prototype scenario (5 laps, start P7 of 10)
 * on a fixed set of seeds per difficulty. Targets live in docs/TUNING.md.
 * Run `npm run balance` to print the full table; BALANCE_RACES sets the count.
 */

const RACES = Number(process.env.BALANCE_RACES ?? 200);
const SEEDS = Array.from({ length: RACES }, (_, i) => 1000 + i);
const SCENARIO = { fieldSize: 10, laps: 5, playerSlot: 6 } as const;

interface Summary {
  winRate: number;
  avgFinish: number;
  blockedSeconds: number;
  dist: Record<number, number>;
}

function summarize(results: { position: number; blocked: number }[]): Summary {
  const dist: Record<number, number> = {};
  for (const r of results) dist[r.position] = (dist[r.position] ?? 0) + 1;
  const n = results.length;
  return {
    winRate: (dist[1] ?? 0) / n,
    avgFinish: results.reduce((a, r) => a + r.position, 0) / n,
    blockedSeconds: results.reduce((a, r) => a + r.blocked, 0) / n,
    dist,
  };
}

function portRun(difficulty: Difficulty): Summary {
  return summarize(
    SEEDS.map((seed) => {
      const r = runBotRace({ seed, difficulty, ...SCENARIO });
      return { position: r.position, blocked: r.blockedSeconds };
    }),
  );
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

describe(`balance: ${RACES} seeded races per difficulty`, () => {
  const port = { rookie: portRun('rookie'), pro: portRun('pro'), legend: portRun('legend') };

  it('prints the balance table', () => {
    const rows = (['rookie', 'pro', 'legend'] as const).map(
      (d) =>
        `${d.padEnd(7)} wins ${pct(port[d].winRate).padStart(6)}  avg P${port[d].avgFinish.toFixed(2)}  stuck ${port[d].blockedSeconds.toFixed(1)} s  ${JSON.stringify(port[d].dist)}`,
    );
    console.log(`\nBalance (${RACES} races each)\n${rows.join('\n')}\n`);
  });

  // Targets from docs/TUNING.md. Equal cars (Dec 11): AI cars share your top
  // speed and gain only in the turns, so six spots in five laps is a big ask
  // on Pro and Legend; full races (and the career's real tracks) carry the
  // targets that matter. The brake is back, so Rookie's forgiving AI loses
  // more to it.
  it('Rookie is in its target range: 80–92% wins, average P1.3–2.0', () => {
    expect(port.rookie.winRate).toBeGreaterThanOrEqual(0.8);
    expect(port.rookie.winRate).toBeLessThanOrEqual(0.92);
    expect(port.rookie.avgFinish).toBeGreaterThanOrEqual(1.3);
    expect(port.rookie.avgFinish).toBeLessThanOrEqual(2.0);
  });

  it('Pro is in its target range: 2–12% wins, average P3.5–P4.75', () => {
    expect(port.pro.winRate).toBeGreaterThanOrEqual(0.02);
    expect(port.pro.winRate).toBeLessThanOrEqual(0.12);
    expect(port.pro.avgFinish).toBeGreaterThanOrEqual(3.5);
    expect(port.pro.avgFinish).toBeLessThanOrEqual(4.75);
  });

  it('Legend is in its target range: average P5.5–P7, a win rare', () => {
    expect(port.legend.winRate).toBeLessThanOrEqual(0.02);
    expect(port.legend.avgFinish).toBeGreaterThanOrEqual(5.5);
    expect(port.legend.avgFinish).toBeLessThanOrEqual(7);
  });

  it('time stuck behind slower cars stays under 15 seconds', () => {
    expect(port.rookie.blockedSeconds).toBeLessThan(15);
    expect(port.pro.blockedSeconds).toBeLessThan(15);
  });
});
