/**
 * What a race records about how it was driven, for tuning the game from real
 * runs (Nolan, Dec 11: time on the gas, time on the brake, the racing line):
 * every car's speed round its best lap and its slowest speed in each turn,
 * and for your car the line across the track, the pedals, where you braked,
 * the mistakes and your place lap by lap. Pure; `stepChase` feeds it.
 */
import { DT, norm, type ChaseCar, type ChaseRace, type ChaseTrack } from './sim';

/** The lap is cut into this many equal pieces from the start line. */
export const SECTORS = 64;

interface Lap {
  /** Speed summed per sector with the ticks counted, and the slowest speed in each turn. */
  v: number[];
  n: number[];
  turn: number[];
}
export interface CarTrace {
  cur: Lap;
  /** The car's best timed lap: average speed per sector, slowest speed per turn. */
  best: { v: number[]; turn: number[] } | null;
}
interface MyLap {
  d: number[];
  gas: number[];
  brake: number[];
  /** How far before each turn the brake first came on (0: not at all). */
  brakeAt: number[];
}
export interface Trace {
  cars: CarTrace[];
  cur: MyLap;
  /** Your best timed lap: the line (meters outside the centerline) and pedal shares per sector. */
  best: MyLap | null;
  /** Seconds under green on full gas, coasting, braking, sliding and on the grass; wall hits; your place at each lap's end. */
  gasT: number;
  coastT: number;
  brakeT: number;
  slideT: number;
  grassT: number;
  greenT: number;
  walls: number;
  places: number[];
  seen: number;
}

const zeros = (n: number) => Array.from({ length: n }, () => 0);
const newLap = (turns: number): Lap => ({
  v: zeros(SECTORS),
  n: zeros(SECTORS),
  turn: Array.from({ length: turns }, () => 1e9),
});
const newMyLap = (turns: number): MyLap => ({
  d: zeros(SECTORS),
  gas: zeros(SECTORS),
  brake: zeros(SECTORS),
  brakeAt: zeros(turns),
});

export function newTrace(t: ChaseTrack, cars: number): Trace {
  return {
    cars: Array.from({ length: cars }, () => ({ cur: newLap(t.turns.length), best: null })),
    cur: newMyLap(t.turns.length),
    best: null,
    gasT: 0,
    coastT: 0,
    brakeT: 0,
    slideT: 0,
    grassT: 0,
    greenT: 0,
    walls: 0,
    places: [],
    seen: 0,
  };
}

/** The turn at `s` (in it), or the next one with the distance to it. */
function turnAt(t: ChaseTrack, s: number): { i: number; dist: number } {
  let next = 0;
  let dist = 1e9;
  for (let i = 0; i < t.turns.length; i++) {
    const u = t.turns[i];
    if (!u) continue;
    if (s >= u.s0 && s < u.s1) return { i, dist: 0 };
    const away = norm(t, u.s0 - s);
    if (away < dist) {
      dist = away;
      next = i;
    }
  }
  return { i: next, dist };
}

/** One tick of one car, after it has moved. */
export function traceCar(race: ChaseRace, c: ChaseCar): void {
  const tr = race.trace;
  const t = race.t;
  const ct = tr.cars[c.i];
  if (!ct || c.done) return;
  const k = Math.min(SECTORS - 1, Math.floor((norm(t, c.s - t.sf) / t.len) * SECTORS));
  ct.cur.v[k] = (ct.cur.v[k] ?? 0) + c.v;
  ct.cur.n[k] = (ct.cur.n[k] ?? 0) + 1;
  const at = turnAt(t, c.s);
  if (at.dist === 0 && c.v < (ct.cur.turn[at.i] ?? 1e9)) ct.cur.turn[at.i] = c.v;
  if (!c.player) return;
  const me = tr.cur;
  me.d[k] = (me.d[k] ?? 0) + c.d;
  me.gas[k] = (me.gas[k] ?? 0) + (c.gas > 0.9 ? 1 : 0);
  me.brake[k] = (me.brake[k] ?? 0) + (c.brake > 0.1 ? 1 : 0);
  if (at.dist > 0 && at.dist < 250 && c.brake > 0.1 && !me.brakeAt[at.i])
    me.brakeAt[at.i] = at.dist;
  if (race.green && race.caution === 0) {
    tr.greenT += DT;
    if (c.brake > 0.1) tr.brakeT += DT;
    else if (c.gas > 0.9) tr.gasT += DT;
    else tr.coastT += DT;
    if (Math.abs(c.slip) > 0.12) tr.slideT += DT;
    if (c.onGrass) tr.grassT += DT;
  }
  if (race.events.length < tr.seen) tr.seen = 0;
  for (let j = tr.seen; j < race.events.length; j++) {
    const e = race.events[j];
    if (e?.type === 'wall' && e.car === c.i) tr.walls++;
  }
  tr.seen = race.events.length;
}

/** A car crossed the line: keep the lap if it was its best timed one, and start the next. */
export function traceLap(race: ChaseRace, c: ChaseCar, best: boolean): void {
  const tr = race.trace;
  const ct = tr.cars[c.i];
  if (!ct) return;
  const turns = race.t.turns.length;
  const avg = (sum: number[], n: number[]) => sum.map((x, i) => x / Math.max(1, n[i] ?? 0));
  if (best) {
    ct.best = { v: avg(ct.cur.v, ct.cur.n), turn: ct.cur.turn.map((x) => (x > 1e8 ? 0 : x)) };
    if (c.player)
      tr.best = {
        d: avg(tr.cur.d, ct.cur.n),
        gas: avg(tr.cur.gas, ct.cur.n),
        brake: avg(tr.cur.brake, ct.cur.n),
        brakeAt: tr.cur.brakeAt.slice(),
      };
  }
  ct.cur = newLap(turns);
  if (c.player) {
    tr.cur = newMyLap(turns);
    tr.places.push(c.place);
  }
}
