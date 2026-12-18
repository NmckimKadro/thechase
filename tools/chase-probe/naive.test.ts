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
  lineD,
  pos,
  stepChase,
  type ChaseInput,
  type ChaseRace,
  type ChaseTrack,
} from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';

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
const GRIP_USE = Number(process.env.NAIVE_GRIP ?? 1.1);
const LAPS = Number(process.env.NAIVE_LAPS ?? 8);
const BAL = process.env.NAIVE_BALANCE ? { balance: Number(process.env.NAIVE_BALANCE) } : {};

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
function thumb(style: string, seed: number) {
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
