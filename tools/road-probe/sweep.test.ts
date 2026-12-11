/**
 * One road tuning number swept with a lone car: `SWEEP=road.breathe VALUES=0.6,1.2 SKILLS=1,1.02 npx vitest run tools/road-probe/sweep --silent=false`
 * (`road.x` is CHASE.road.x, `chase.x` CHASE.x).
 */
import { it } from 'vitest';
import { ROAD_COURSES } from '../../src/data/tracks';
import { chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';

it.skipIf(process.env.SWEEP === undefined)('sweep a road tuning number', { timeout: 900_000 }, () => {
  const out: string[] = [];
  const t = chaseTrack(ROAD_COURSES[0]!);
  const [where, key] = (process.env.SWEEP ?? 'road.breathe').split('.') as [string, string];
  const C = (where === 'road' ? CHASE.road : CHASE) as unknown as Record<string, number>;
  const was = C[key]!;
  for (const x of (process.env.VALUES ?? String(was)).split(',').map(Number)) {
    C[key] = x;
    for (const skill of (process.env.SKILLS ?? '1,1.02').split(',').map(Number)) {
      const solo = createChaseRace({ track: t, seed: 1, laps: 4, entries: [{ num: '1', skill, pace: 1 }], playerSlot: 0, cautions: false });
      let grass = 0, slide = 0, lift = 0;
      while (!solo.over && solo.tick < 60 * 400) {
        stepChase(solo, null);
        if (solo.player.onGrass) grass++;
        if (Math.abs(solo.player.slip) > 0.06) slide++;
        if (solo.player.gas < 0.5 && solo.player.brake < 0.05) lift++;
      }
      out.push(`${key} ${x} skill ${skill}: lap ${solo.stats.bestLap.toFixed(2)} grass ${(grass / 60).toFixed(1)}s slide ${(slide / 60).toFixed(1)}s coast ${(lift / 60).toFixed(1)}s`);
    }
  }
  C[key] = was;
  console.log(out.join('\n'));
});
