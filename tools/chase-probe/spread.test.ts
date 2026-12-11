/**
 * Setups and styles in the field: where cars run across the track, and whether
 * any setup or style wins too much. `SPREAD=6 npx vitest run tools/chase-probe/spread --silent=false`
 * (SPREAD=n races a track; PROBE_TRACKS=a,b; SPREAD_LEVEL=legend; SPREAD_FLAT=1 for no setups).
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase, turnInfo } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';

const N = Number(process.env.SPREAD ?? 0);
const only = (process.env.PROBE_TRACKS ?? 'lone-pine,the-handle,cedar-hollow,crossroads,music-city,millbrook').split(',');
const LEVEL = (process.env.SPREAD_LEVEL ?? 'legend') as Difficulty;

it.skipIf(!process.env.SPREAD)('spread probe', { timeout: 1_800_000 }, () => {
  if (process.env.SPREAD_FLAT) {
    const S = CHASE.setup as { gain: number; loss: number; lanePerStep: number };
    S.gain = 0;
    S.loss = 0;
    S.lanePerStep = 0;
  }
  const out: string[] = [];
  const all = { step: new Map<number, number[]>(), style: new Map<string, number[]>() };
  for (const track of TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track, Number(process.env.CHASE_POWER ?? 1));
    const byStep = new Map<number, number[]>();
    const byStyle = new Map<string, number[]>();
    let sd = 0, sdN = 0, beside = 0, ticks = 0, walls = 0, cautions = 0, passes = 0, leadChanges = 0;
    for (let seed = 1; seed <= N; seed++) {
      // Equal cars and drivers, so only setup and style separate them.
      const entries = Array.from({ length: 24 }, (_, i) => aiEntry(String(i), 3.5, 0, LEVEL));
      const r = createChaseRace({ track: t, seed, laps: 10, entries, playerSlot: 23 });
      let leader = -1;
      while (!r.over && r.tick < 60 * 900) {
        stepChase(r, null);
        for (const e of r.events) if (e.type === 'wall') walls++;
        r.events.length = 0;
        if (r.green && r.caution === 0 && r.tick % 12 === 0) {
          const l = r.order[0];
          if (l && l.i !== leader) {
            if (leader >= 0) leadChanges++;
            leader = l.i;
          }
          const inTurn = r.cars.filter((c) => turnInfo(t, c.s).u >= 0.3 && turnInfo(t, c.s).u <= 0.7);
          if (inTurn.length > 3) {
            const m = inTurn.reduce((a, c) => a + c.d, 0) / inTurn.length;
            sd += Math.sqrt(inTurn.reduce((a, c) => a + (c.d - m) ** 2, 0) / inTurn.length);
            sdN++;
          }
          ticks += r.cars.length;
          for (const c of r.cars)
            if (r.cars.some((o) => o !== c && Math.abs(o.prog - c.prog) < 4.5 && Math.abs(o.d - c.d) > 1.6)) beside++;
        }
      }
      cautions += r.stats.cautions;
      passes += r.stats.passes;
      for (const c of r.cars) {
        if (c.player) continue;
        for (const [map, key] of [[byStep, c.setup], [all.step, c.setup], [byStyle, c.style], [all.style, c.style]] as [Map<number | string, number[]>, number | string][]) {
          if (!map.has(key)) map.set(key, []);
          map.get(key)!.push(c.place);
        }
      }
    }
    const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(1);
    const steps = [-2, -1, 0, 1, 2].map((k) => `${k}:${avg(byStep.get(k) ?? [])}`).join(' ');
    const styles = [...byStyle.entries()].map(([k, v]) => `${k}:${avg(v)}`).join(' ');
    out.push(`${track.id.padEnd(13)} spread mid-turn ${(sd / Math.max(1, sdN)).toFixed(2)} m | side by side ${((100 * beside) / Math.max(1, ticks)).toFixed(0)}% | lead changes ${(leadChanges / N).toFixed(1)} | cautions ${(cautions / N).toFixed(1)} | walls ${(walls / N).toFixed(1)} | place by setup ${steps} | by style ${styles}`);
  }
  const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(1);
  out.push(`ALL place by setup ${[-2, -1, 0, 1, 2].map((k) => `${k}:${avg(all.step.get(k) ?? [])}(${all.step.get(k)?.length ?? 0})`).join(' ')} | by style ${[...all.style.entries()].map(([k, v]) => `${k}:${avg(v)}(${v.length})`).join(' ')}`);
  console.log('\n' + out.join('\n'));
});
