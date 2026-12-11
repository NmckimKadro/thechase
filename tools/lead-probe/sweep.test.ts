/**
 * Equal-car sweep: tries AI.equal settings for one difficulty in-process and
 * prints the prototype scenario (P7 of 10, 5 laps) and a 20-car, 25-lap race
 * from P12, so the knobs can be tuned without editing tuning.ts each time.
 *
 *   SWEEP=pro SWEEP_SETS='0.8,0.15,0.012,0.004;0.6,0.15,0.02,0.004' npx vitest run tools/lead-probe/sweep --silent=false
 */
import { describe, it } from 'vitest';
import { runBotRace, tuning, type Difficulty } from '../../src/sim';
import { trackById } from '../../src/data/tracks';

const DIFF = process.env.SWEEP as Difficulty | undefined;
const SETS = (process.env.SWEEP_SETS ?? '').split(';').filter(Boolean);
const N = Number(process.env.SWEEP_RACES ?? 80);
const FULL = Number(process.env.SWEEP_FULL ?? 30);
const TRACKS = process.env.SWEEP_TRACKS?.split(',') ?? [];

describe.skipIf(!DIFF)('equal-car sweep', () => {
  it('sweep', () => {
    const lines = [`${DIFF}: swoop,perStar,trim,cornerPerStar  proto wins/avg  full20 wins/top5/avg`];
    for (const set of SETS) {
      const [swoop, swoopPerStar, trim, perStar] = set.split(',').map(Number);
      Object.assign(tuning.AI.equal[DIFF!]!, { swoop, swoopPerStar, trim, perStar });
      let w = 0, p = 0;
      for (let i = 0; i < N; i++) {
        const r = runBotRace({ seed: 1000 + i, difficulty: DIFF!, fieldSize: 10, laps: 5, playerSlot: 6 });
        if (r.position === 1) w++;
        p += r.position;
      }
      let fw = 0, f5 = 0, fp = 0;
      for (let i = 0; i < FULL; i++) {
        const r = runBotRace({ seed: 5000 + i, difficulty: DIFF!, fieldSize: 20, laps: 25, playerSlot: 12 }, 900);
        if (r.position === 1) fw++;
        if (r.position <= 5) f5++;
        fp += r.position;
      }
      const per: string[] = [];
      let allW = 0;
      let allP = 0;
      for (const id of TRACKS) {
        const track = trackById(id);
        const laps = Math.round(25000 / track.length);
        let tw = 0, tp = 0;
        const n = Number(process.env.SWEEP_PER ?? Math.max(1, Math.round(FULL / 3)));
        for (let i = 0; i < n; i++) {
          const r = runBotRace({ seed: 9000 + i, difficulty: DIFF!, fieldSize: 20, laps, playerSlot: 12, track }, 1500);
          if (r.position === 1) tw++;
          tp += r.position;
        }
        per.push(`${id.slice(0, 6)} ${((tw / n) * 100).toFixed(0)}% P${(tp / n).toFixed(1)}`);
        allW += tw / n;
        allP += tp / n;
      }
      lines.push(
        `  ${set.padEnd(24)} ${((w / N) * 100).toFixed(0).padStart(3)}% P${(p / N).toFixed(2)}   ${((fw / FULL) * 100).toFixed(0).padStart(3)}% ${((f5 / FULL) * 100).toFixed(0).padStart(3)}% P${(fp / FULL).toFixed(2)}  tracks ${((allW / Math.max(1, TRACKS.length)) * 100).toFixed(0)}% P${(allP / Math.max(1, TRACKS.length)).toFixed(1)}\n    ${per.join('  ')}`,
      );
    }
    console.log(lines.join('\n'));
  }, 3_600_000);
});
