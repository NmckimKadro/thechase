/**
 * Every oval's least-bending line against the AI: the line's own lap with and
 * without the apron, and a lone AI car. `PLAN=1 npx vitest run tools/chase-probe/plan --silent=false`
 * (PROBE_TRACKS=a,b; PLAN_SKILL=1.02).
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { chaseTrack, createChaseRace, limits, stepChase } from '../../src/chase/sim';
import { raceLine } from '../../src/chase/line';

const only = process.env.PROBE_TRACKS?.split(',');
const skill = Number(process.env.PLAN_SKILL ?? 1.02);

it.skipIf(!process.env.PLAN)('plan probe', { timeout: 900_000 }, () => {
  const rows: string[] = [];
  for (const track of TRACKS) {
    if (only && !only.includes(track.id)) continue;
    const t = chaseTrack(track);
    const lim = limits(t);
    const spec = { path: t.path, len: t.len, half: lim.hi, grip: t.grip, use: (t.cornerK * skill) ** 2, vmax: t.vmax, a0: t.a0, brake: 7.5 };
    const onTrack = raceLine({ ...spec, inside: -lim.loTrack });
    const apron = raceLine({ ...spec, inside: -lim.lo });
    const solo = createChaseRace({ track: t, seed: 1, laps: 4, entries: [{ num: '1', skill, pace: 1 }], playerSlot: 0, cautions: false });
    while (!solo.over && solo.tick < 60 * 400) stepChase(solo, null);
    rows.push(`${track.id.padEnd(14)} ${track.kind.padEnd(13)} lone AI ${solo.stats.bestLap.toFixed(2)} | line on track ${onTrack.lap.toFixed(2)} | line with apron ${apron.lap.toFixed(2)}`);
  }
  console.log('\n' + rows.join('\n'));
});
