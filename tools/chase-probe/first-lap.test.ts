/**
 * The first lap and pressure (Nolan, Dec 26): his logged races were decided on lap 1 (7 spots
 * gained there, 2 over the rest) and most had no caution. A modeled thumb (thumb.ts) starts deep
 * in a Legend field the size of the regional tour's: the spots it gains on lap 1 and after, plus
 * the field's own racing on lap 1, AI mistakes, spins, hits and cautions.
 * `FIRST=6 npx vitest run tools/chase-probe/first-lap --silent=false` (FIRST=n races a track;
 * PROBE_TRACKS; FIRST_LEVEL; FIRST_STYLES=line,brake; FIRST_FIELD; FIRST_SLOT; FIRST_LAPS;
 * FIRST_POWER; FIRST_SET=k=v or fight.k=v for CHASE overrides)
 */
import { it } from 'vitest';
import { ALL_TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase, turnInfo } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';
import { thumb } from './thumb';

const N = Number(process.env.FIRST ?? 0);
const only = (
  process.env.PROBE_TRACKS ??
  'lone-pine,windy-city,crossroads,music-city,millbrook,granite-falls,red-mesa,cedar-hollow'
).split(',');
const LEVEL = (process.env.FIRST_LEVEL ?? 'legend') as Difficulty;
const STYLES = (process.env.FIRST_STYLES ?? 'line,brake').split(',');
const FIELD = Number(process.env.FIRST_FIELD ?? 24);
const SLOT = Number(process.env.FIRST_SLOT ?? 15);
const LAPS = Number(process.env.FIRST_LAPS ?? 7);
const POWER = Number(process.env.FIRST_POWER ?? 0.84);

it.skipIf(!N)('first lap probe', { timeout: 3_600_000 }, () => {
  for (const kv of (process.env.FIRST_SET ?? '').split(',').filter(Boolean)) {
    const [k = '', v] = kv.split('=');
    const path = k.split('.');
    let o = CHASE as unknown as Record<string, unknown>;
    for (const p of path.slice(0, -1)) o = o[p] as Record<string, unknown>;
    o[path[path.length - 1] ?? ''] = Number(v);
  }
  const out: string[] = [];
  for (const style of STYLES) {
    const all = { n: 0, one: 0, rest: 0, hits1: 0, hits: 0, spins: 0, cautions: 0, none: 0, slips: 0, swaps1: 0, swaps: 0, wide1: 0, contacts: 0, damage: 0, wins: 0, lapOne: 0, pace: 0, inTurn: 0, inside: 0, gained: 0 };
    const row = (name: string, a: typeof all) =>
      `${name.padEnd(14)} lap 1 ${(a.one / a.n).toFixed(1).padStart(5)} rest ${(a.rest / a.n).toFixed(1).padStart(5)} wins ${a.wins}/${a.n} | field swaps lap 1 ${(a.swaps1 / a.n).toFixed(0)}, a later lap ${(a.swaps / a.n / (LAPS - 1)).toFixed(0)} | door to door lap 1 ${((100 * a.wide1) / a.n).toFixed(0)}% | leader's lap 1 ${(a.lapOne / a.n).toFixed(2)} s | hits lap 1 ${(a.hits1 / a.n).toFixed(1)} all ${(a.hits / a.n).toFixed(1)} | mistakes ${(a.slips / a.n).toFixed(1)} spins ${(a.spins / a.n).toFixed(1)} cautions ${(a.cautions / a.n).toFixed(2)}, none in ${a.none}/${a.n} | you: lap against the field's best ${(a.pace / a.n).toFixed(2)} s, lap 1 passes ${((100 * a.inTurn) / Math.max(1, a.gained)).toFixed(0)}% in turns ${((100 * a.inside) / Math.max(1, a.gained)).toFixed(0)}% inside, contacts ${(a.contacts / a.n).toFixed(1)} damage ${(a.damage / a.n).toFixed(0)}`;
    for (const id of only) {
      const track = ALL_TRACKS.find((x) => x.id === id);
      if (!track) continue;
      const t = chaseTrack(track, POWER);
      const a = Object.fromEntries(Object.keys(all).map((k) => [k, 0])) as typeof all;
      for (let seed = 1; seed <= N; seed++) {
        const entries = Array.from({ length: FIELD - 1 }, (_, i) =>
          aiEntry(String(i), 3 - i / (FIELD - 2), 0, LEVEL),
        );
        entries.splice(SLOT, 0, { num: 'P', skill: 1, pace: 1 });
        const r = createChaseRace({ track: t, seed, laps: LAPS, entries, playerSlot: SLOT, ...(LEVEL === 'legend' ? { outAt: CHASE.outAt } : {}), cautions: LEVEL !== 'rookie' });
        const drive = thumb(style, seed);
        let one = 0;
        let last = new Map<number, number>();
        const behind = new Map<number, number>();
        let side = 0;
        let ticks = 0;
        while (!r.over && r.tick < 60 * 900) {
          stepChase(r, style === 'ai' ? null : drive(r));
          const first = (r.order[0]?.prog ?? 0) < t.len;
          for (const e of r.events) {
            if (e.type === 'hit') {
              a.hits++;
              if (first) a.hits1++;
            } else if (e.type === 'spin') a.spins++;
            else if (e.type === 'mistake') a.slips++;
          }
          r.events.length = 0;
          if (!one && r.player.lap >= 1) one = r.player.place;
          if (first && r.green) a.lapOne += 1 / 60;
          if (!r.green || r.caution !== 0) {
            last = new Map();
            continue;
          }
          if (r.tick % 15) continue;
          const now = new Map(r.order.map((c, k) => [c.i, k]));
          for (const [i, k] of now) {
            const was = last.get(i);
            if (was !== undefined && k < was) {
              if (first) a.swaps1 += was - k;
              else a.swaps += was - k;
            }
          }
          last = now;
          if (!first) continue;
          for (const o of r.cars) {
            // Cars you got past since the last look, and where.
            const ds = r.player.prog - o.prog;
            if (o !== r.player && ds > 0 && (behind.get(o.i) ?? 1) <= 0) {
              const ti = turnInfo(t, r.player.s);
              a.gained++;
              if (ti.u >= 0) a.inTurn++;
              if ((o.d - r.player.d) * ti.dir > 0) a.inside++;
            }
            behind.set(o.i, ds);
          }
          for (const c of r.cars) {
            ticks++;
            if (r.cars.some((o) => o !== c && Math.abs(((o.s - c.s + t.len * 1.5) % t.len) - t.len / 2) < CHASE.carLength && Math.abs(o.d - c.d) < 3.4)) side++;
          }
        }
        const place = r.out ? FIELD : r.player.place;
        a.n++;
        a.wide1 += side / Math.max(1, ticks);
        a.one += SLOT + 1 - (one || place);
        a.rest += (one || place) - place;
        if (place === 1) a.wins++;
        a.cautions += r.stats.cautions;
        if (!r.stats.cautions) a.none++;
        a.pace += r.player.best - r.stats.fieldBest;
        a.contacts += r.stats.contacts;
        a.damage += r.player.damage;
      }
      for (const k of Object.keys(all) as (keyof typeof all)[]) all[k] += a[k];
      out.push(row(id, a));
    }
    out.push(row(`ALL ${style}`, all));
  }
  console.log(`\n${LEVEL}, from ${SLOT + 1}th of ${FIELD}, ${LAPS} laps, ${N} races a track\n` + out.join('\n'));
});
