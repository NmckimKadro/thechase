/**
 * Bump drafting on the superspeedways: how much of the time AI cars are nose to
 * tail and pushing, how fast the lines run, lead changes and wrecks, and whether
 * a car you push stays in front of you.
 * `PUSH=4 npx vitest run tools/chase-probe/push --silent=false` (PUSH=n races; PROBE_TRACKS; PUSH_LEVEL; PUSH_FIELD).
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';

const N = Number(process.env.PUSH ?? 0);
const only = (process.env.PROBE_TRACKS ?? 'bayshore,thunder-flats,peach-state').split(',');
const LEVEL = (process.env.PUSH_LEVEL ?? 'legend') as Difficulty;
const FIELD = Number(process.env.PUSH_FIELD ?? 40);

it.skipIf(!process.env.PUSH)('push probe', { timeout: 1_800_000 }, () => {
  const out: string[] = [];
  for (const track of TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track);
    let locked = 0, pushing = 0, ticks = 0, lead = 0, cautions = 0, hits = 0, spins = 0, vLead = 0, vN = 0, dmg = 0;
    let tandem = 0, tandemN = 0, myLocked = 0, myTicks = 0;
    const finishes: number[] = [];
    for (let seed = 1; seed <= N; seed++) {
      const entries = Array.from({ length: FIELD }, (_, i) => aiEntry(String(i), 3 + (i % 5) * 0.5, 0, LEVEL));
      const r = createChaseRace({ track: t, seed, laps: 8, entries, playerSlot: Math.floor(FIELD / 2) });
      let leader = -1;
      while (!r.over && r.tick < 60 * 900) {
        stepChase(r, null);
        for (const e of r.events) {
          if (e.type === 'hit') hits++;
          if (e.type === 'spin') spins++;
        }
        r.events.length = 0;
        if (!r.green || r.caution !== 0 || r.tick % 6 !== 0) continue;
        const l = r.order[0];
        if (l && l.i !== leader) {
          if (leader >= 0) lead++;
          leader = l.i;
        }
        if (l) {
          vLead += l.v / t.vmax;
          vN++;
        }
        for (const c of r.cars) {
          ticks++;
          // The nearest car ahead on my line.
          let room = 1e9;
          for (const o of r.cars) {
            if (o === c) continue;
            let ds = (o.s - c.s) % t.len;
            if (ds < -t.len / 2) ds += t.len;
            if (ds > t.len / 2) ds -= t.len;
            if (ds > 0 && Math.abs(o.d - c.d) < 1.4) room = Math.min(room, ds - CHASE.carLength);
          }
          const on = room < 0.5;
          if (on) {
            locked++;
            if (c.gas > 0.5) pushing++;
            tandem += c.v / t.vmax;
            tandemN++;
          }
          if (c.player) {
            myTicks++;
            if (on) myLocked++;
          }
        }
      }
      cautions += r.stats.cautions;
      dmg += r.player.damage;
      finishes.push(r.player.place);
    }
    out.push(
      `${track.id.padEnd(14)} on a bumper ${((100 * locked) / ticks).toFixed(0)}% of the time, on the gas there ${((100 * pushing) / Math.max(1, locked)).toFixed(0)}% | ` +
        `leader ${((100 * vLead) / vN).toFixed(1)}% of top speed, cars on a bumper ${((100 * tandem) / Math.max(1, tandemN)).toFixed(1)}% | ` +
        `lead changes ${(lead / N).toFixed(1)} cautions ${(cautions / N).toFixed(1)} hard hits ${(hits / N).toFixed(1)} spins ${(spins / N).toFixed(1)} | ` +
        `test car on a bumper ${((100 * myLocked) / Math.max(1, myTicks)).toFixed(0)}%, finishes ${finishes.join(',')} dmg ${(dmg / N).toFixed(0)}`,
    );
  }
  console.log(`${LEVEL}, ${FIELD} cars, 8 laps, ${N} races a track\n` + out.join('\n'));
});
