/**
 * Your steering on the pack tracks: a modelled thumb (it corrects five times a second, a
 * little off each time) tries to sit on the bumper of the car ahead, with the pack steering
 * and with the old steering (CHASE.pack.steerAngle 0). Prints how far off line it runs, the
 * share of the time it's tucked in the draft, walls and finish.
 * `HANDS=4 npx vitest run tools/chase-probe/hands --silent=false` (HANDS=n races; PROBE_TRACKS; HANDS_NOISE thumb error, default 0.08).
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import {
  aiEntry,
  chaseTrack,
  createChaseRace,
  pos,
  stepChase,
  tangent,
  type ChaseInput,
  type ChaseRace,
} from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import { createRng, nextFloat } from '../../src/sim/rng';

const N = Number(process.env.HANDS ?? 0);
const only = (process.env.PROBE_TRACKS ?? 'bayshore,thunder-flats,peach-state').split(',');
const NOISE = Number(process.env.HANDS_NOISE ?? 0.08);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where the thumb wants to be: tucked under the car just ahead in its lane, or in that lane. */
function target(r: ChaseRace, lane: number): number {
  const p = r.player;
  const t = r.t;
  let best = 1e9;
  let d = lane;
  for (const o of r.cars) {
    if (o === p) continue;
    let ds = (o.s - p.s) % t.len;
    if (ds < -t.len / 2) ds += t.len;
    if (ds > 0 && ds < 30 && Math.abs(o.d - lane) < 1.5 && ds < best) {
      best = ds;
      d = o.d;
    }
  }
  return d;
}

function run(trackId: string, seed: number, pack: boolean, kp: number) {
  const track = TRACKS.find((x) => x.id === trackId)!;
  const t = chaseTrack(track);
  const save = CHASE.pack.steerAngle;
  CHASE.pack.steerAngle = pack ? save : 0;
  const entries = Array.from({ length: 24 }, (_, i) => aiEntry(String(i), 3 + (i % 5) * 0.5, 0, 'pro'));
  entries.splice(12, 0, { num: 'me', skill: 0.985, pace: 1 });
  const r = createChaseRace({ track: t, seed, laps: 6, entries, playerSlot: 12 });
  const rng = createRng(seed * 7919);
  const rand = () => nextFloat(rng);
  const inp: ChaseInput = { steer: 0, gas: 1, brake: 0 };
  let thumb = 0;
  let lane = r.player.d;
  let err2 = 0;
  let n = 0;
  let tucked = 0;
  let walls = 0;
  while (!r.over && r.tick < 60 * 600) {
    const p = r.player;
    if (r.tick % 12 === 0) {
      const e = target(r, lane) - p.d; // + means the target is further out
      const ds = 2;
      const a = pos(t, p.s - ds, p.d);
      const b = pos(t, p.s + ds, p.d);
      const bend = wrap(tangent(t, p.s + ds) - tangent(t, p.s - ds)) / Math.hypot(b.x - a.x, b.y - a.y);
      // Out is to the right (negative steer). The old car needs the bend held by hand: this
      // thumb knows it exactly, which is kinder than a person.
      const cap = (CHASE.overHands * 34) / Math.max(p.v, 6);
      const ff = pack ? 0 : (bend * p.v) / cap;
      const want = ff - kp * e + kp * 0.8 * p.dRate;
      const raw = Math.sign(want) * Math.pow(Math.min(1, Math.abs(want)), 1 / 1.35);
      thumb = Math.max(-1, Math.min(1, raw + (rand() * 2 - 1) * NOISE));
    }
    const shaped = Math.sign(thumb) * Math.pow(Math.abs(thumb), 1.35);
    inp.steer += (shaped - inp.steer) * Math.min(1, (1 / 60) * 16);
    stepChase(r, inp);
    if (process.env.HANDS_TRACE && r.tick % 120 === 0)
      console.log(`${pack ? 'P' : 'O'} t${(r.tick / 60).toFixed(0)} place ${p.place} dmg ${p.damage.toFixed(0)} d ${p.d.toFixed(1)} tgt ${target(r, lane).toFixed(1)} v ${p.v.toFixed(0)} steer ${inp.steer.toFixed(2)} green ${r.green}`);
    for (const e of r.events) if (e.type === 'wall' && e.car === p.i) walls++;
    r.events.length = 0;
    if (r.green && r.caution === 0) {
      const e = target(r, lane) - p.d;
      err2 += e * e;
      n++;
      if (p.draft > 0.6) tucked++;
    }
  }
  CHASE.pack.steerAngle = save;
  return { rms: Math.sqrt(err2 / Math.max(1, n)), tucked: tucked / Math.max(1, n), walls, place: r.player.place };
}

it.skipIf(!process.env.HANDS)('hands probe', { timeout: 1_800_000 }, () => {
  const out: string[] = [];
  for (const id of only) {
    for (const pack of [false, true]) {
      // The best thumb for each steering: try a few gains, keep the steadiest.
      let best = { kp: 0, rms: 1e9, tucked: 0, walls: 0, places: [] as number[] };
      for (const kp of pack ? [0.2, 0.4, 0.7, 1.2] : [0.03, 0.06, 0.12, 0.25]) {
        let rms = 0, tucked = 0, walls = 0;
        const places: number[] = [];
        for (let seed = 1; seed <= N; seed++) {
          const o = run(id, seed, pack, kp);
          rms += o.rms / N;
          tucked += o.tucked / N;
          walls += o.walls / N;
          places.push(o.place);
        }
        if (process.env.HANDS_ALL)
          out.push(`  ${id} ${pack ? 'pack' : 'old '} gain ${kp}: off line ${rms.toFixed(2)} m, draft ${(100 * tucked).toFixed(0)}%, walls ${walls.toFixed(1)}, finishes ${places.join(',')}`);
        if (rms < best.rms) best = { kp, rms, tucked, walls, places };
      }
      out.push(
        `${id.padEnd(13)} ${pack ? 'pack steering' : 'old steering '} best thumb gain ${best.kp}: off line ${best.rms.toFixed(2)} m, ` +
          `in the draft ${(100 * best.tucked).toFixed(0)}%, wall touches ${best.walls.toFixed(1)}, finishes ${best.places.join(',')}`,
      );
    }
  }
  console.log('\n' + out.join('\n'));
});
