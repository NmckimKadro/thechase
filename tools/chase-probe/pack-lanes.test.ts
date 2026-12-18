/**
 * Lanes on the pack tracks (Nolan, Dec 18: lane 2 is clearly slower than the bottom, even in a
 * perfect two-wide race). A lone car, and a line of three nose to tail, held in each lane: the
 * best lap of the lone car and of the line's leader.
 * `PACKLANES=1 npx vitest run tools/chase-probe/pack-lanes --silent=false` (PROBE_TRACKS; PACKLANES_SET=k=v or pack.k=v for CHASE overrides)
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, lineD, stepChase } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';

it.skipIf(!process.env.PACKLANES)('pack lanes', { timeout: 900_000 }, () => {
  for (const kv of (process.env.PACKLANES_SET ?? '').split(',').filter(Boolean)) {
    const [k, v] = kv.split('=');
    const path = (k ?? '').split('.');
    let o = CHASE as unknown as Record<string, unknown>;
    for (const p of path.slice(0, -1)) o = o[p] as Record<string, unknown>;
    o[path[path.length - 1] ?? ''] = Number(v);
  }
  const only = (process.env.PROBE_TRACKS ?? 'bayshore,thunder-flats,peach-state').split(',');
  const rows: string[] = [];
  for (const track of TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track);
    const lap = (lane: number, n: number) => {
      const entries = Array.from({ length: n }, (_, i) => aiEntry(String(i + 1), 4, 0, 'legend'));
      const r = createChaseRace({ track: t, seed: 1, laps: 5, entries, playerSlot: n - 1, cautions: false });
      // Line them up nose to tail in the lane.
      while (!r.over && r.tick < 60 * 900) {
        for (const c of r.cars) c.lane = lane;
        stepChase(r, null);
        r.events.length = 0;
      }
      return Math.min(...r.cars.map((c) => c.best || 1e9));
    };
    const cells: string[] = [];
    for (const lane of [0, 1, 2]) {
      cells.push(`L${lane + 1} (d ${lineD(t, 0, lane).toFixed(1)}) lone ${lap(lane, 1).toFixed(2)} line ${lap(lane, 3).toFixed(2)}`);
    }
    rows.push(`${track.id.padEnd(14)} ${cells.join(' | ')}`);
  }
  console.log('\n' + rows.join('\n'));
});
