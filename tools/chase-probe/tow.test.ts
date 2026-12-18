/**
 * The tow (Nolan, Dec 18): how much the car behind gains in the draft, and how long that speed
 * carries once it pulls out. Per track: a lone car's top speed, two equal AI cars nose to tail
 * (the follower's best speed over the leader's, and how often the lead changes in a few laps), and
 * a car let go at 5% over its top speed: seconds until half of that is gone.
 * `TOW=1 npx vitest run tools/chase-probe/tow --silent=false` (PROBE_TRACKS, TOW_LAPS=6, TOW_POWER=1, TOW_SEEDS=8, TOW_SET=k=v)
 */
import { it } from 'vitest';
import { ALL_TRACKS } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, stepChase } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';

const only = (process.env.PROBE_TRACKS ?? 'neon-valley,lone-pine,millbrook,thunder-flats,bayshore').split(',');
const LAPS = Number(process.env.TOW_LAPS ?? 6);

it.skipIf(!process.env.TOW)('tow', { timeout: 900_000 }, () => {
  // TOW_SET=dirtyAir=0.03,carry=0.5 to try CHASE numbers.
  for (const kv of (process.env.TOW_SET ?? '').split(',').filter(Boolean)) {
    const [k, v] = kv.split('=');
    (CHASE as unknown as Record<string, number>)[k ?? ''] = Number(v);
  }
  const SEEDS = Number(process.env.TOW_SEEDS ?? 8);
  const rows: string[] = [];
  for (const track of ALL_TRACKS) {
    if (!only.includes(track.id)) continue;
    const t = chaseTrack(track, Number(process.env.TOW_POWER ?? 1));
    // Two equal cars: the leader on pole, the follower right behind on the inside line.
    let changes = 0;
    let gain = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const e = (n: string) => ({ ...aiEntry(n, 4, 0, 'legend'), style: 'clean' as const });
      const r = createChaseRace({ track: t, seed, laps: LAPS, entries: [e('1'), e('2'), e('3')], playerSlot: 2, cautions: false });
      let leader = '';
      while (!r.over && r.tick < 60 * 600) {
        stepChase(r, null);
        r.events.length = 0;
        const a = r.order[0];
        const b = r.order[1];
        if (r.green && a && b) {
          if (leader && a.num !== leader) changes++;
          leader = a.num;
          gain = Math.max(gain, b.v / Math.max(1, a.v) - 1);
        }
      }
    }
    // A lone car let go at 5% over its top speed on the gas: time until half the extra is gone.
    const solo = createChaseRace({ track: t, seed: 1, laps: 3, entries: [{ num: '1', skill: 1, pace: 1 }], playerSlot: 0, cautions: false });
    while (!solo.green && solo.tick < 60 * 60) stepChase(solo, { steer: 0, gas: 1, brake: 0 });
    for (let k = 0; k < 60 * 8; k++) stepChase(solo, null);
    const c = solo.player;
    // Find the start of a straight and push the car's speed 5% over the track's top speed.
    let half = 0;
    for (let k = 0; k < 60 * 40 && !half; k++) {
      stepChase(solo, null);
      if (Math.abs(c.v - t.vmax) < 0.02 * t.vmax && c.gas > 0.9 && !half) {
        const v0 = t.vmax * 1.05;
        const s = v0 / Math.max(1, c.v);
        c.vx *= s;
        c.vy *= s;
        c.v = v0;
        for (let j = 1; j < 60 * 30; j++) {
          stepChase(solo, null);
          if (c.v < t.vmax * 1.025 || c.gas < 0.9) {
            half = c.gas < 0.9 ? -j / 60 : j / 60;
            break;
          }
        }
        if (!half) half = 30;
      }
    }
    rows.push(
      `${track.id.padEnd(14)} ${t.pack ? 'pack' : '    '} top ${t.vmax.toFixed(1)} m/s | follower's best over the leader +${(100 * gain).toFixed(1)}% | lead changes ${(changes / SEEDS).toFixed(1)} a race | 5% extra half gone in ${half > 0 ? half.toFixed(1) + ' s' : `${(-half).toFixed(1)} s (lifted)`}`,
    );
  }
  console.log('\n' + rows.join('\n'));
});
