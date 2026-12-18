/**
 * Tight or loose: the test driver from 13th in a 20-car Legend field, by how many
 * rounds its setup missed (TUNE_RACES=n, PROBE_TRACKS=a,b; TUNE_GRIP / TUNE_SPEED override
 * CHASE.balance). The test driver feels only the grip and speed; `NAIVE_BALANCE` in
 * tools/chase-probe/naive shows the handling with a modeled thumb.
 * `TUNE_RACES=8 npx vitest run tools/setup-check/tune --silent=false`
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import { aiBalance } from '../../src/career/balance';

const N = Number(process.env.TUNE_RACES ?? 0);
it.skipIf(!N)('setup miss effect', { timeout: 1_800_000 }, () => {
  const B = CHASE.balance as { grip: number; speed: number };
  if (process.env.TUNE_GRIP) B.grip = Number(process.env.TUNE_GRIP);
  if (process.env.TUNE_SPEED) B.speed = Number(process.env.TUNE_SPEED);
  const only = (process.env.PROBE_TRACKS ?? 'lone-pine,millbrook,crossroads').split(',');
  const tunes: (number | undefined)[] = [undefined, 0, 1, 2, 3, 4];
  const lines: string[] = [];
  const byAi: number[][] = [[], [], []];
  for (const track of TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track, 1);
    const row: string[] = [];
    for (const pt of tunes) {
      let sum = 0;
      let wins = 0;
      for (let seed = 1; seed <= N; seed++) {
        let u = seed * 7919;
        const rnd = () => ((u = (Math.imul(u, 48271) >>> 0) % 2147483647) / 2147483647);
        const entries = Array.from({ length: 20 }, (_, i) => {
          const stars = 3 + (i % 5) * 0.5;
          const team = 2 + (i % 8);
          const e = aiEntry(String(i), stars, 0, 'legend');
          return pt === undefined ? e : { ...e, balance: aiBalance(team, stars, rnd()) };
        });
        entries[12] = { num: '88', skill: 0.985, pace: 1, ...(pt === undefined ? {} : { balance: pt }) };
        const r = createChaseRace({ track: t, seed, laps: 8, entries, playerSlot: 12 });
        while (!r.over && r.tick < 60 * 900) {
          stepChase(r, null);
          r.events.length = 0;
        }
        const place = r.order.findIndex((c) => c.player) + 1;
        sum += place;
        if (place === 1) wins++;
        if (pt === 0) {
          r.order.forEach((c, k) => {
            if (c.player) return;
            const tu = Math.abs(entries[c.i]?.balance ?? 0);
            byAi[Math.min(2, tu)]?.push(k + 1);
          });
        }
      }
      row.push(`${pt === undefined ? 'none' : pt}: avg ${(sum / N).toFixed(1)} win ${Math.round((100 * wins) / N)}%`);
    }
    lines.push(`${track.id}  ${row.join(' | ')}`);
  }
  const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(1);
  lines.push(`AI avg finish by miss: 0 ${avg(byAi[0]!)} (n${byAi[0]!.length}), 1 ${avg(byAi[1]!)} (n${byAi[1]!.length}), 2+ ${avg(byAi[2]!)} (n${byAi[2]!.length})`);
  console.log(lines.join('\n'));
});
