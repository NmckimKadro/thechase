import { describe, expect, it } from 'vitest';
import { createRng, nextFloat, runBotRace, type Difficulty } from '../src/sim';
import { loadPrototype } from './prototype-loader';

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

/** The harness bot from tools/sim-harness.js, driving the prototype itself on the same seeds. */
function prototypeRun(difficulty: 'rookie' | 'pro'): Summary {
  const rng = createRng(0);
  const proto = loadPrototype(() => nextFloat(rng));
  return summarize(
    SEEDS.map((seed) => {
      Object.assign(rng, createRng(seed));
      proto.setDifficulty(difficulty);
      proto.start();
      const inp = proto.input();
      inp.push = true;
      proto.setPressedAt(2.7);
      let t = 0;
      let blocked = 0;
      while (proto.state() !== 'done' && t < 200) {
        if (proto.state() === 'race') {
          const P = proto.player();
          if (difficulty === 'pro') {
            inp.push = (P.tire ?? 0) > 30 || P.s > proto.finishLine() - proto.lapLength();
          }
          const [a, g] = proto.aheadOf(P);
          if (a && g < 22 && Math.abs(P.lane - P.lt) < 0.05) {
            blocked += 1 / 60;
            const opts = [P.lt - 1, P.lt + 1].filter((L) => L >= 0 && L <= 2 && !proto.sideHit(L));
            if (opts.length) {
              let best = opts[0] ?? P.lt;
              let bg = -1;
              for (const L of opts) {
                let gg = 1e9;
                for (const o of proto.cars())
                  if (o !== P && Math.abs(o.lt - L) < 0.5 && o.s > P.s)
                    gg = Math.min(gg, o.s - P.s);
                if (gg > bg) {
                  bg = gg;
                  best = L;
                }
              }
              proto.shift(best - P.lt > 0 ? 1 : -1);
            }
          }
        }
        proto.update(1 / 60);
        t += 1 / 60;
      }
      const position = proto.state() === 'done' ? proto.rank(proto.player()) : 11;
      return { position, blocked };
    }),
  );
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

describe(`balance: ${RACES} seeded races per difficulty`, () => {
  const port = { rookie: portRun('rookie'), pro: portRun('pro') };

  it('prints the balance table', () => {
    const rows = (['rookie', 'pro'] as const).map(
      (d) =>
        `${d.padEnd(7)} wins ${pct(port[d].winRate).padStart(6)}  avg P${port[d].avgFinish.toFixed(2)}  stuck ${port[d].blockedSeconds.toFixed(1)} s  ${JSON.stringify(port[d].dist)}`,
    );
    console.log(`\nBalance (${RACES} races each)\n${rows.join('\n')}\n`);
  });

  // Contact damage (Phase 1) changed Pro on purpose: dumps now cost speed and
  // spins. Rookie has no aero damage, so it still has to match the prototype.
  // The prototype's Pro numbers on these seeds are recorded in TUNING.md.
  it(
    'Rookie reproduces the prototype within ±5 points on the same seeds',
    { timeout: 120_000 },
    () => {
      for (const d of ['rookie'] as const) {
        const proto = prototypeRun(d);
        console.log(
          `${d} prototype: wins ${pct(proto.winRate)}, avg P${proto.avgFinish.toFixed(2)}`,
        );
        expect(Math.abs(port[d].winRate - proto.winRate), d).toBeLessThanOrEqual(0.05);
        expect(Math.abs(port[d].avgFinish - proto.avgFinish), d).toBeLessThanOrEqual(0.5);
      }
    },
  );

  // Targets from docs/TUNING.md.
  it('Rookie is in its target range: 75–85% wins, average P1.5–2.5', () => {
    expect(port.rookie.winRate).toBeGreaterThanOrEqual(0.75);
    expect(port.rookie.winRate).toBeLessThanOrEqual(0.85);
    expect(port.rookie.avgFinish).toBeGreaterThanOrEqual(1.5);
    expect(port.rookie.avgFinish).toBeLessThanOrEqual(2.5);
  });

  it('Pro stays inside the prototype band until Phase 1 retunes it (target 20–30%)', () => {
    // The prototype runs hot on Pro (29–40% wins). Phase 1's rebalance task
    // brings it into 20–30% and tightens this check to the target.
    expect(port.pro.winRate).toBeGreaterThanOrEqual(0.2);
    expect(port.pro.winRate).toBeLessThanOrEqual(0.45);
  });

  it('time stuck behind slower cars stays under 15 seconds', () => {
    expect(port.rookie.blockedSeconds).toBeLessThan(15);
    expect(port.pro.blockedSeconds).toBeLessThan(15);
  });
});
