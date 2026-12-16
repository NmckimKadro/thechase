/**
 * Which lane is fastest on each oval: a lone Legend car with a balanced setup
 * held in one lane, its best lap from the bottom to the wall. On a track whose
 * real fast line is up by the wall (`groove: 'top'`) the top lane should win.
 * `LANES=1 npx vitest run tools/track-check/lanes --silent=false` (PROBE_TRACKS=a,b)
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';

const LANES = [0, 0.9, 1.8, 2.6];

it.skipIf(!process.env.LANES)('fastest lane', { timeout: 900_000 }, () => {
  const only = process.env.PROBE_TRACKS?.split(',');
  const rows: string[] = [];
  for (const track of TRACKS) {
    if (only && !only.includes(track.id)) continue;
    const t = chaseTrack(track, Number(process.env.CHASE_POWER ?? 1));
    if (t.pack) continue;
    const laps = LANES.map((lane) => {
      const r = createChaseRace({
        track: t,
        seed: 1,
        laps: 4,
        entries: [aiEntry('88', 4, 0, 'legend')],
        playerSlot: 0,
        cautions: false,
        setup: { step: 0, quality: 1 },
      });
      const car = r.cars[0];
      if (!car) return 0;
      while (!r.over && r.tick < 60 * 600) {
        car.lane = lane;
        stepChase(r, null);
        r.events.length = 0;
      }
      return car.best;
    });
    const best = Math.min(...laps);
    const groove = track.grooves?.map((g) => (g ? g.join('+') : '=')).join(',') ?? '-';
    rows.push(
      `${track.id.padEnd(14)} groove ${groove.padEnd(12)} ${laps.map((l, i) => `L${LANES[i]} ${l.toFixed(3)}${l === best ? '*' : ' '}`).join('  ')}`,
    );
  }
  console.log('\n' + rows.join('\n'));
});
