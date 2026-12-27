/**
 * A person's thumb for the probes (from the playtest critic, Dec 16): a reaction delay of 150 to
 * 250 ms, a little error, and a driving style (see naive.test.ts). NAIVE_GRIP: the share of the
 * track's grip it brakes for.
 */
import { lineD, pos, type ChaseInput, type ChaseRace, type ChaseTrack } from '../../src/chase/sim';

const GRIP_USE = Number(process.env.NAIVE_GRIP ?? 1.1);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function curv(t: ChaseTrack, s: number): number {
  const L = t.len;
  s = ((s % L) + L) % L;
  for (const q of t.turns) {
    const a = q.s0;
    const b = q.s1;
    if ((a <= b && s >= a && s <= b) || (a > b && (s >= a || s <= b))) return (q.dir ?? 1) / q.r;
  }
  return 0;
}

interface Hist {
  s: number;
  d: number;
  h: number;
  v: number;
  x: number;
  y: number;
  yaw: number;
  vx: number;
  vy: number;
}

/** A thumb: returns the input for this tick. */
export function thumb(style: string, seed: number) {
  let r = seed * 7919 + 13;
  const rnd = () => {
    r = (r * 16807) % 2147483647;
    return r / 2147483647;
  };
  const hist: Hist[] = [];
  let react = 0;
  let steer = 0;
  let raw = 0;
  let brake = 0;
  return (race: ChaseRace): ChaseInput => {
    const t = race.t;
    const p = race.player;
    hist.push({ s: p.s, d: p.d, h: p.h, v: p.v, x: p.x, y: p.y, yaw: p.yaw, vx: p.vx, vy: p.vy });
    if (hist.length > 40) hist.shift();
    if (race.tick % 3 === 0) {
      if (react <= 0) react = Math.round((0.15 + rnd() * 0.1) * 60);
      react -= 3;
      const lag = Math.max(0, Math.min(hist.length - 1, react));
      const s0 = hist[hist.length - 1 - lag]!;
      const ls = lag / 60;
      const seen = { s: s0.s + s0.v * ls, d: s0.d, v: s0.v, h: s0.h + s0.yaw * ls, x: s0.x + s0.vx * ls, y: s0.y + s0.vy * ls };
      const look = 6 + seen.v * 0.5;
      let dT = 0;
      if (style === 'line') dT = lineD(t, seen.s + look, 0);
      else if (style === 'wall') dT = t.o - 1.6;
      else if (style === 'inside') dT = t.road ? -Math.sign(curv(t, seen.s + look)) * (t.o - 1.5) : -t.o + 1.2;
      // Traffic: ease away from a car alongside, pull out round a slower one ahead.
      for (const o of race.cars) {
        if (o === p) continue;
        let ds = o.s - p.s;
        ds -= Math.round(ds / t.len) * t.len;
        if (ds > -6 && ds < 6 && Math.abs(o.d - p.d) < 3) dT = o.d > p.d ? Math.min(dT, o.d - 3) : Math.max(dT, o.d + 3);
        else if (ds >= 6 && ds < 25 && Math.abs(o.d - dT) < 2.4 && o.v < p.v + 0.5) dT = o.d + (o.d > -2 ? -3 : 3);
      }
      dT = Math.max(-t.o + 0.8, Math.min(t.o - 1.2, dT)) + (rnd() - 0.5) * 0.3;
      const aim = pos(t, seen.s + look, dT);
      const err = wrap(Math.atan2(aim.y - seen.y, aim.x - seen.x) - seen.h);
      const k = curv(t, seen.s + look * 0.5);
      const cap = Math.min(seen.v / 7, (1.3 * t.grip) / Math.max(seen.v, 6));
      // The thumb knows the bend ahead (a little short of it) and corrects for the aim.
      const ff = Math.max(-1, Math.min(1, (seen.v * k) / Math.max(cap, 0.05))) * 0.8;
      const ffRaw = Math.sign(ff) * Math.pow(Math.abs(ff), 1 / 1.35);
      raw = Math.max(-1, Math.min(1, ffRaw + err * 1.5 + (rnd() - 0.5) * 0.1));
      brake = 0;
      if (style === 'line' || style === 'brake') {
        let need = Infinity;
        for (let a = 0; a < 220; a += 6) {
          const kk = Math.abs(curv(t, seen.s + a));
          if (kk > 0) {
            const vc = Math.sqrt((t.grip * GRIP_USE) / kk);
            need = Math.min(need, Math.sqrt(vc * vc + 2 * 9 * Math.max(0, a - seen.v * 0.25)));
          }
        }
        brake = seen.v > need + 0.5 ? 1 : 0;
      }
    }
    // The game shapes the thumb (screen.ts) and smooths it.
    const shaped = Math.sign(raw) * Math.pow(Math.abs(raw), 1.35);
    steer += (shaped - steer) * Math.min(1, (1 / 60) * 16);
    return { steer, gas: brake ? 0 : 1, brake };
  };
}
