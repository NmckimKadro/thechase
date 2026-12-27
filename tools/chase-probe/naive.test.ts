/**
 * The playtest critic's drivers, in the sim (Dec 16): a person's thumb with a reaction delay
 * (150 to 250 ms) and a little error, in four styles. `middle` holds the gas and steers for
 * the middle of the track, never braking (the driver that shouldn't win); `line` follows the
 * racing line and brakes for each turn at a speed it guesses from the grip (NAIVE_GRIP,
 * share of the track's grip); `brake` steers for the middle and brakes the same way; `wall` and `inside` ride one edge. Each starts 11th of 20 and races Short-ish.
 * Also a lone lap per style against a lone 4-star AI car.
 * `NAIVE=4 npx vitest run tools/chase-probe/naive --silent=false`
 * (NAIVE_BALANCE=-3 sets your car's setup miss, tight or loose;
 * NAIVE_SET=a=1,b=2 to try CHASE numbers; NAIVE=n races per style; PROBE_TRACKS; NAIVE_LEVELS=rookie,pro,legend; NAIVE_STYLES; NAIVE_POWER; NAIVE_LAPS).
 */
import { it } from 'vitest';
import { ALL_TRACKS } from '../../src/data/tracks';
import {
  aiEntry,
  chaseTrack,
  createChaseRace,
  stepChase,
  type ChaseTrack,
} from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';
import { thumb } from './thumb';

// NAIVE_SET=overHands=1.1,slideGas=0.8 tries CHASE numbers without editing tuning.ts.
for (const kv of (process.env.NAIVE_SET ?? '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('=');
  (CHASE as unknown as Record<string, number>)[k!] = Number(v);
}

const N = Number(process.env.NAIVE ?? 0);
const only = (
  process.env.PROBE_TRACKS ??
  'lone-pine,cedar-hollow,blue-ridge,the-handle,red-mesa,granite-falls,thunder-flats,seneca-hollow'
).split(',');
const LEVELS = (process.env.NAIVE_LEVELS ?? 'rookie,pro,legend').split(',') as Difficulty[];
const STYLES = (process.env.NAIVE_STYLES ?? 'middle,brake,wall,inside').split(',');
const POWER = Number(process.env.NAIVE_POWER ?? 1);
const LAPS = Number(process.env.NAIVE_LAPS ?? 8);
const BAL = process.env.NAIVE_BALANCE ? { balance: Number(process.env.NAIVE_BALANCE) } : {};

function field(level: Difficulty, n: number) {
  return Array.from({ length: n }, (_, i) => aiEntry(String(i), 4.5 - (i / (n - 1)) * 2, 0, level));
}

function race(track: ChaseTrack, style: string, level: Difficulty, seed: number) {
  const entries = field(level, 19);
  entries.splice(10, 0, { num: 'P', skill: 1, pace: 1, ...BAL });
  // As the game sets it: Legend ends your race on heavy damage.
  const r = createChaseRace({ track, seed, laps: LAPS, entries, playerSlot: 10, ...(level === 'legend' ? { outAt: CHASE.outAt } : {}) });
  const drive = thumb(style, seed);
  let walls = 0;
  let brakeT = 0;
  let n = 0;
  while (!r.over && r.tick < 60 * 900) {
    const inp = drive(r);
    stepChase(r, inp);
    if (r.green) {
      n++;
      if (inp.brake > 0) brakeT++;
    }
    for (const e of r.events) if (e.type === 'wall' && e.car === r.player.i && e.mag > 1.5) walls++;
    r.events.length = 0;
  }
  const mid = r.cars
    .filter((c) => !c.player && c.best > 0)
    .map((c) => c.best)
    .sort((a, b) => a - b);
  return {
    // Out on damage: classified last, as the game does.
    place: r.out ? r.n : r.player.place,
    best: r.stats.bestLap,
    fieldBest: r.stats.fieldBest,
    median: mid[Math.floor(mid.length / 2)] ?? 0,
    walls,
    damage: r.player.damage,
    out: r.out,
    brake: brakeT / Math.max(1, n),
  };
}

function lone(track: ChaseTrack, style: string | null, level: Difficulty) {
  const entries = style ? [{ num: 'P', skill: 1, pace: 1, ...BAL }] : [aiEntry('A', 4, 0, level)];
  const r = createChaseRace({ track, seed: 3, laps: 4, entries, playerSlot: 0, cautions: false });
  const drive = style ? thumb(style, 3) : null;
  while (!r.over && r.tick < 60 * 400) {
    stepChase(r, drive ? drive(r) : null);
    r.events.length = 0;
  }
  return r.stats.bestLap;
}

it.skipIf(!N)('naive drivers', { timeout: 3_600_000 }, () => {
  const out: string[] = [];
  const tally: Record<string, number[]> = {};
  for (const id of only) {
    const tr = ALL_TRACKS.find((x) => x.id === id);
    if (!tr) continue;
    const t = chaseTrack(tr, POWER);
    const lanes = STYLES.map((s) => `${s} ${lone(t, s, 'pro').toFixed(2)}`).join(', ');
    out.push(`${id} lone laps: AI 4* pro ${lone(t, null, 'pro').toFixed(2)} legend ${lone(t, null, 'legend').toFixed(2)} | ${lanes}`);
    for (const level of LEVELS)
      for (const style of STYLES) {
        const rs = Array.from({ length: N }, (_, k) => race(t, style, level, k + 1));
        const avg = (f: (x: (typeof rs)[number]) => number) => rs.reduce((a, x) => a + f(x), 0) / rs.length;
        if (!t.pack && !t.road) (tally[`${level} ${style}`] ??= []).push(...rs.map((x) => x.place));
        out.push(
          `  ${level.padEnd(6)} ${style.padEnd(6)} 11th -> ${rs.map((x) => (x.out ? `${x.place}x` : x.place)).join(',').padEnd(14)} avg ${avg((x) => x.place).toFixed(1).padStart(4)} | best ${avg((x) => x.best).toFixed(2)} field ${avg((x) => x.fieldBest).toFixed(2)} median ${avg((x) => x.median).toFixed(2)} | walls ${avg((x) => x.walls).toFixed(1)} dmg ${avg((x) => x.damage).toFixed(0)} brake ${(100 * avg((x) => x.brake)).toFixed(0)}%`,
        );
      }
  }
  out.push('\nAverage finish from 11th of 20, ovals that are not pack tracks:');
  for (const [k, v] of Object.entries(tally))
    out.push(`  ${k.padEnd(14)} ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)}  wins ${v.filter((x) => x === 1).length}/${v.length}  top 5 ${v.filter((x) => x <= 5).length}/${v.length}`);
  console.log('\n' + out.join('\n'));
});
