import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';

it.skipIf(!process.env.SCHECK)('setup check', { timeout: 600_000 }, () => {
  const only = (process.env.PROBE_TRACKS ?? 'lone-pine,crossroads,the-handle').split(',');
  for (const track of TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track, 1);
    const rows: string[] = [];
    for (const lane of [0.2, 1.3, 2.6]) {
      for (const q of [0, 1]) {
        const cells: string[] = [];
        for (const step of [-2, -1, 0, 1, 2]) {
          const r = createChaseRace({ track: t, seed: 1, laps: 5, entries: [aiEntry('88', 4, 0, 'legend')], playerSlot: 0, cautions: false, setup: { step, quality: q } });
          r.cars[0].lane = lane;
          while (!r.over && r.tick < 60 * 600) { stepChase(r, null); r.cars[0].lane = lane; r.events.length = 0; }
          cells.push(r.cars[0].best.toFixed(3));
        }
        rows.push(`lane ${lane} q${q}: ${cells.join('  ')}`);
      }
    }
    console.log(`${track.id}\n${rows.join('\n')}`);
  }
});
