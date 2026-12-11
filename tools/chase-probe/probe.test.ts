/**
 * The chase-view race on every track: a lone car's lap and wall hits, then the
 * bot in your car from mid-pack. `npx vitest run tools/chase-probe --silent=false`
 * (CHASE_RACES=n, default 3; CHASE_LEVEL=pro; PROBE_TRACKS=a,b to narrow).
 */
import { it } from 'vitest';
import { ALL_TRACKS as TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseLapSeconds, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';
import type { Difficulty } from '../../src/sim';

const RACES = Number(process.env.CHASE_RACES ?? 3);
const LEVEL = (process.env.CHASE_LEVEL ?? 'pro') as Difficulty;
const only = process.env.PROBE_TRACKS?.split(',');

it('chase probe', { timeout: 600_000 }, () => {
  const rows: string[] = [];
  for (const track of TRACKS) {
    if (only && !only.includes(track.id)) continue;
    const t = chaseTrack(track, Number(process.env.CHASE_POWER ?? 1));
    const solo = createChaseRace({ track: t, seed: 1, laps: 4, entries: [{ num: '1', skill: 1, pace: 1 }], playerSlot: 0, cautions: false });
    let walls = 0;
    while (!solo.over && solo.tick < 60 * 400) {
      stepChase(solo, null);
      for (const e of solo.events) if (e.type === 'wall') walls++;
      solo.events.length = 0;
    }
    const lap = solo.stats.bestLap;
    const places: number[] = [];
    let cautions = 0;
    let dmg = 0;
    for (let seed = 1; seed <= RACES; seed++) {
      const entries = Array.from({ length: 24 }, (_, i) => aiEntry(String(i), 4.5 - (i / 23) * 2.5, 0, LEVEL));
      entries[12] = { num: 'P', skill: 0.985, pace: 1 };
      const r = createChaseRace({ track: t, seed, laps: 6, entries, playerSlot: 12 });
      while (!r.over && r.tick < 60 * 900) {
        stepChase(r, null);
        r.events.length = 0;
      }
      places.push(r.player.place);
      cautions += r.stats.cautions;
      dmg += r.player.damage;
    }
    rows.push(
      `${track.id.padEnd(14)} ${track.kind.padEnd(13)} ${track.miles}mi len ${t.len.toFixed(0).padStart(4)} R ${t.turns.map((u) => u.r.toFixed(0)).join('/')} grip ${t.grip.toFixed(1)} bank ${track.banking} | solo lap ${lap.toFixed(1)} (est ${chaseLapSeconds(track).toFixed(1)}) walls ${walls} | P13 -> ${places.join(',')} cautions ${cautions} dmg ${(dmg / RACES).toFixed(0)}`,
    );
  }
  console.log('\n' + rows.join('\n'));
});
