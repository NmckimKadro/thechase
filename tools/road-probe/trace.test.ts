/**
 * A logged run against the AI: sector by sector, the player's best lap, the
 * line's plan and a lone AI car. `RUN=/tmp/pace.json npx vitest run tools/road-probe/trace --silent=false`
 * (the file is GET /api/chase?op=pace; RUN_SKILL=1.02 the lone car's skill).
 */
import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { ALL_TRACKS } from '../../src/data/tracks';
import { chaseTrack, createChaseRace, roadLine, stepChase } from '../../src/chase/sim';
import { sample } from '../../src/chase/line';

it.skipIf(process.env.RUN === undefined)('run trace', { timeout: 900_000 }, () => {
  const data = JSON.parse(readFileSync(process.env.RUN!, 'utf8')) as { latest: any[] };
  const skill = Number(process.env.RUN_SKILL ?? 1.02);
  const out: string[] = [];
  for (const run of data.latest) {
    const track = ALL_TRACKS.find((x) => x.id === run.track);
    if (!track || !run.drive) continue;
    if (process.env.RUN_TRACK && run.track !== process.env.RUN_TRACK) continue;
    const t = chaseTrack(track, Number(process.env.RUN_POWER ?? 1));
    const L = roadLine(t);
    const solo = createChaseRace({ track: t, seed: 1, laps: 4, entries: [{ num: '1', skill, pace: 1 }], playerSlot: 0, cautions: false });
    while (!solo.over && solo.tick < 60 * 400) stepChase(solo, null);
    const b = solo.trace.cars[0]!.best!;
    const n = run.drive.sectors as number;
    out.push(`${run.track} ${run.level}: you ${run.best} field ${run.fieldBest} lone AI(${skill}) ${solo.stats.bestLap.toFixed(2)} plan ${L.lap.toFixed(2)} half ${t.o}`);
    out.push('sec  you   aiRace lone  planV planVc | youD lineD | gas brake');
    for (let i = 0; i < n; i++) {
      const s = t.sf + ((i + 0.5) / n) * t.len;
      out.push(
        `${String(i).padStart(2)}  ${run.drive.v[i].toFixed(1)}  ${run.drive.aiV[i].toFixed(1)}  ${(b.v[i] ?? 0).toFixed(1)}  ${sample(L, L.v, s).toFixed(1)}  ${Math.min(99, sample(L, L.vc, s)).toFixed(1)} | ${run.drive.d[i].toFixed(1)} ${sample(L, L.d, s).toFixed(1)} | ${run.drive.gas[i]} ${run.drive.brake[i]}`,
      );
    }
  }
  console.log(out.join('\n'));
});
