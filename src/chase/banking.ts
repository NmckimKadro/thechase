/** The banking along a track, for the view and the grip: pure, so it can be tested. */
import { CHASE } from './tuning';
import { turnInfo, type ChaseTrack } from './sim';

const BANK_STEP = 2;
const bankDeg = new WeakMap<ChaseTrack, Float32Array>();
const gripShare = new WeakMap<ChaseTrack, Float32Array>();

/** Which turn `s` is in, or -1. */
function turnIndex(t: ChaseTrack, s: number): number {
  for (let i = 0; i < t.turns.length; i++) {
    const u = t.turns[i];
    if (u && s >= u.s0 && s < u.s1) return i;
  }
  return -1;
}

/** Whether `s` is on an arc that isn't a turn (a tri-oval's dogleg, a D's long sweep). */
function onDogleg(t: ChaseTrack, s: number): boolean {
  for (const p of t.path.pieces) if (p.kind === 'arc' && s >= p.s0 && s < p.s0 + p.len) return true;
  return false;
}

/** Two passes of a moving average round the lap, `w` samples either side. */
function smooth(a: Float32Array, w: number): Float32Array {
  const n = a.length;
  let cur = a;
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(n);
    let sum = 0;
    for (let j = -w; j <= w; j++) sum += cur[(j + n) % n] ?? 0;
    for (let i = 0; i < n; i++) {
      b[i] = sum / (2 * w + 1);
      sum += (cur[(i + w + 1) % n] ?? 0) - (cur[(i - w + n) % n] ?? 0);
    }
    cur = b;
  }
  return cur;
}

/**
 * The banking at each point, degrees: each turn its own (Pocono's three turns
 * differ, Darlington's ends differ), a dogleg its own, held through a short
 * chute between two turns, then smoothed along the lap so it rolls in and out
 * gently. (Each turn used to roll in and out on its own, which left humps
 * where turns sit close together.)
 */
export function bankProfile(t: ChaseTrack): Float32Array {
  const had = bankDeg.get(t);
  if (had) return had;
  const n = Math.max(8, Math.round(t.len / BANK_STEP));
  const a = new Float32Array(n);
  const [flat] = t.bank;
  for (let i = 0; i < n; i++) {
    const s = (i * t.len) / n;
    const k = turnIndex(t, s);
    if (k >= 0) {
      a[i] = t.turnBanks[k] ?? flat;
      continue;
    }
    const ti = turnInfo(t, s);
    const chute = ti.dist + ti.since;
    // Between two turns: blend from the one behind to the one ahead, held up through a short chute.
    const nt = t.turns.length;
    const ahead = t.turns.findIndex((u) => u.s0 > s);
    const next = ahead < 0 ? 0 : ahead;
    const prev = (next + nt - 1) % nt;
    const f = chute > 0 ? ti.since / chute : 0;
    const turnDeg = (t.turnBanks[prev] ?? flat) * (1 - f) + (t.turnBanks[next] ?? flat) * f;
    const hold = chute < 60 ? 1 : chute > 160 ? 0 : 1 - (chute - 60) / 100;
    const base = onDogleg(t, s) ? t.doglegBank : flat;
    a[i] = base + (Math.max(base, turnDeg) - base) * hold;
  }
  const w = Math.round(Math.min(50, Math.max(25, t.len * 0.03)) / BANK_STEP);
  const out = smooth(a, w);
  bankDeg.set(t, out);
  return out;
}

function at(a: Float32Array, len: number, s: number): number {
  const n = a.length;
  const x = (((s % len) + len) % len) * (n / len);
  const i = Math.floor(x) % n;
  const f = x - Math.floor(x);
  return (a[i] ?? 0) * (1 - f) + (a[(i + 1) % n] ?? 0) * f;
}

/** The banking at `s`, radians. */
export function bankAt(t: ChaseTrack, s: number): number {
  if (t.bank[0] === t.bank[1]) return (t.bank[0] * Math.PI) / 180;
  return (at(bankProfile(t), t.len, s) * Math.PI) / 180;
}

/**
 * Grip at `s` against the track's (`t.grip`): a turn banked steeper than the
 * one `grip` was worked out for holds more (Pocono's turn 1), a flatter one less
 * (its turn 3). 1 on the straights and wherever the turns are banked alike.
 */
export function bankGrip(t: ChaseTrack, s: number): number {
  if (t.road || t.turnBanks.every((b) => b === t.gripBank)) return 1;
  let a = gripShare.get(t);
  if (!a) {
    const n = Math.max(8, Math.round(t.len / BANK_STEP));
    a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = turnIndex(t, (i * t.len) / n);
      a[i] = k < 0 ? 1 : 1 + ((t.turnBanks[k] ?? t.gripBank) - t.gripBank) * CHASE.gripPerDegree;
    }
    a = smooth(a, Math.round(20 / BANK_STEP));
    gripShare.set(t, a);
  }
  return at(a, t.len, s);
}
