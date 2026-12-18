/**
 * Racing for position (Nolan, Dec 18: "they should fight more for position than for the line").
 * A field of Legend AI cars of mixed stars, gridded in a seeded order, on the ovals that aren't pack
 * tracks: lead changes, passes for position under green, passes for the lead, time door to door,
 * hard hits, spins and cautions, and how far the fastest cars got from where they started.
 * `FIGHT=4 npx vitest run tools/chase-probe/fight --silent=false` (FIGHT=n races; PROBE_TRACKS; FIGHT_LEVEL; FIGHT_FIELD; FIGHT_LAPS; FIGHT_SET=k=v for CHASE overrides)
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';

const N = Number(process.env.FIGHT ?? 0);
const only = (process.env.PROBE_TRACKS ?? 'lone-pine,neon-valley,music-city,millbrook,red-mesa,first-state').split(',');
const LEVEL = (process.env.FIGHT_LEVEL ?? 'legend') as Difficulty;
const FIELD = Number(process.env.FIGHT_FIELD ?? 20);
const LAPS = Number(process.env.FIGHT_LAPS ?? 10);

it.skipIf(!process.env.FIGHT)('fight probe', { timeout: 1_800_000 }, () => {
  for (const kv of (process.env.FIGHT_SET ?? '').split(',').filter(Boolean)) {
    const [k, v] = kv.split('=');
    const path = (k ?? '').split('.');
    let o = CHASE as unknown as Record<string, unknown>;
    for (const p of path.slice(0, -1)) o = o[p] as Record<string, unknown>;
    o[path[path.length - 1] ?? ''] = Number(v);
  }
  const out: string[] = [];
  const hist = [0, 0, 0, 0, 0, 0];
  const all = { lead: 0, passes: 0, hits: 0, spins: 0, cautions: 0, n: 0 };
  for (const track of TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track);
    let tries = 0, made = 0, lead = 0, passes = 0, leadPasses = 0, hits = 0, spins = 0, cautions = 0, side = 0, ticks = 0, gained = 0;
    for (let seed = 1; seed <= N; seed++) {
      // Stars 3 to 5, gridded in a seeded shuffle so quick cars start behind slow ones.
      const stars = Array.from({ length: FIELD }, (_, i) => 3 + (2 * i) / (FIELD - 1));
      let x = seed * 9301 + 49297;
      for (let i = stars.length - 1; i > 0; i--) {
        x = (x * 9301 + 49297) % 233280;
        const j = Math.floor((x / 233280) * (i + 1));
        [stars[i], stars[j]] = [stars[j] ?? 0, stars[i] ?? 0];
      }
      const entries = stars.map((s, i) => aiEntry(String(i + 1), s, 0, LEVEL));
      const r = createChaseRace({ track: t, seed, laps: LAPS, entries, playerSlot: FIELD - 1 });
      let leader = -1;
      let last = new Map<number, number>();
      const on = new Map<number, { o: (typeof r.cars)[number] }>();
      while (!r.over && r.tick < 60 * 1200) {
        stepChase(r, null);
        for (const c of r.cars) {
          const p = on.get(c.i);
          if (!p && c.passD !== null && c.passO) {
            tries++;
            on.set(c.i, { o: c.passO });
          } else if (p && c.passD === null) {
            let ds = (p.o.s - c.s) % t.len;
            if (ds < -t.len / 2) ds += t.len;
            if (ds > t.len / 2) ds -= t.len;
            if (ds < 0) made++;
            hist[ds < -3 ? 0 : ds < 0 ? 1 : ds < 3 ? 2 : ds < 8 ? 3 : ds < 20 ? 4 : 5]++;
            on.delete(c.i);
          }
        }
        for (const e of r.events) {
          if (e.type === 'hit') hits++;
          if (e.type === 'spin') spins++;
        }
        r.events.length = 0;
        if (!r.green || r.caution !== 0) {
          last = new Map();
          continue;
        }
        if (r.tick % 15 !== 0) continue;
        const now = new Map<number, number>();
        r.order.forEach((c, p) => now.set(c.i, p));
        for (const [i, p] of now) {
          const was = last.get(i);
          if (was !== undefined && p < was) {
            passes += was - p;
            if (p === 0) leadPasses++;
          }
        }
        last = now;
        const l = r.order[0];
        if (l && l.i !== leader) {
          if (leader >= 0) lead++;
          leader = l.i;
        }
        for (const c of r.cars) {
          ticks++;
          for (const o of r.cars) {
            if (o === c) continue;
            let ds = (o.s - c.s) % t.len;
            if (ds < -t.len / 2) ds += t.len;
            if (ds > t.len / 2) ds -= t.len;
            if (Math.abs(ds) < CHASE.carLength && Math.abs(o.d - c.d) < 3.2) {
              side++;
              break;
            }
          }
        }
      }
      cautions += r.stats.cautions;
      // The five quickest cars: spots gained from the grid.
      const quick = [...r.cars].sort((a, b) => b.skill - a.skill).slice(0, 5);
      for (const c of quick) gained += r.cars.indexOf(c) + 1 - c.place;
    }
    all.lead += lead; all.passes += passes; all.hits += hits; all.spins += spins; all.cautions += cautions; all.n += N;
    out.push(
      `${track.id.padEnd(12)} passes tried ${(tries / N).toFixed(0)} made ${((100 * made) / Math.max(1, tries)).toFixed(0)}% | lead changes ${(lead / N).toFixed(1)} | passes ${(passes / N).toFixed(0)} (${(leadPasses / N).toFixed(1)} for the lead) | door to door ${((100 * side) / Math.max(1, ticks)).toFixed(0)}% | hits ${(hits / N).toFixed(1)} spins ${(spins / N).toFixed(1)} cautions ${(cautions / N).toFixed(1)} | top 5 cars gained ${(gained / N / 5).toFixed(1)} spots`,
    );
  }
  out.push(
    `ALL          lead changes ${(all.lead / all.n).toFixed(1)} | passes ${(all.passes / all.n).toFixed(0)} | hits ${(all.hits / all.n).toFixed(1)} spins ${(all.spins / all.n).toFixed(1)} cautions ${(all.cautions / all.n).toFixed(1)}`,
  );
  console.log('end gap <-3,<0,<3,<8,<20,more: ' + hist.join(' '));
  console.log(`${LEVEL}, ${FIELD} cars, ${LAPS} laps, ${N} races a track\n` + out.join('\n'));
});
