/**
 * How far the AI is from the limit: a lone car's best lap by corner skill on
 * every oval, with wall hits. `LIMIT=1 npx vitest run tools/chase-probe/limit --silent=false`
 * (PROBE_TRACKS=a,b to narrow; LIMIT_SKILLS=0.96,1,1.04).
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';

const only = process.env.PROBE_TRACKS?.split(',');
const SKILLS = (process.env.LIMIT_SKILLS ?? '0.945,0.965,0.99,1.02,1.05,1.08,1.11').split(',').map(Number);

it.skipIf(!process.env.LIMIT)('limit probe', { timeout: 900_000 }, () => {
  const rows: string[] = [];
  for (const track of TRACKS) {
    if (only && !only.includes(track.id)) continue;
    const t = chaseTrack(track, Number(process.env.CHASE_POWER ?? 1));
    const cells: string[] = [];
    for (const skill of SKILLS) {
      const solo = createChaseRace({ track: t, seed: 1, laps: 4, entries: [{ num: '1', skill, pace: 1 }], playerSlot: 0, cautions: false });
      let walls = 0;
      let slide = 0;
      while (!solo.over && solo.tick < 60 * 400) {
        stepChase(solo, null);
        for (const e of solo.events) if (e.type === 'wall') walls++;
        solo.events.length = 0;
        slide = Math.max(slide, Math.abs(solo.player.slip));
      }
      cells.push(`${skill}: ${solo.stats.bestLap.toFixed(2)}${walls ? ` w${walls}` : ''}${slide > 0.1 ? ` s${slide.toFixed(2)}` : ''}`);
    }
    rows.push(`${track.id.padEnd(14)} ${track.kind.padEnd(13)} ${cells.join(' | ')}`);
  }
  console.log('\n' + rows.join('\n'));
});
