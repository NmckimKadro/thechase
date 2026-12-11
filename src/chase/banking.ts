/** The banking along a track, for the view: pure, so it can be tested. */
import { turnInfo, type ChaseTrack } from './sim';

const BANK_STEP = 2;
const bankShare = new WeakMap<ChaseTrack, Float32Array>();
/**
 * How much of the turns' banking the track carries at each point, 0 to 1: full in the turns, held
 * through a short chute between two turns, then smoothed twice along the lap so it rolls in and out
 * gently. (Each turn used to roll in and out on its own, which left humps where turns sit close together.)
 */
export function bankProfile(t: ChaseTrack): Float32Array {
  const had = bankShare.get(t);
  if (had) return had;
  const n = Math.max(8, Math.round(t.len / BANK_STEP));
  let a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ti = turnInfo(t, (i * t.len) / n);
    if (ti.u >= 0) a[i] = 1;
    else {
      const chute = ti.dist + ti.since;
      a[i] = chute < 60 ? 1 : chute > 160 ? 0 : 1 - (chute - 60) / 100;
    }
  }
  const w = Math.round(Math.min(50, Math.max(25, t.len * 0.03)) / BANK_STEP);
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(n);
    let sum = 0;
    for (let j = -w; j <= w; j++) sum += a[(j + n) % n] ?? 0;
    for (let i = 0; i < n; i++) {
      b[i] = sum / (2 * w + 1);
      sum += (a[(i + w + 1) % n] ?? 0) - (a[(i - w + n) % n] ?? 0);
    }
    a = b;
  }
  bankShare.set(t, a);
  return a;
}
/** The banking at `s`, radians. */
export function bankAt(t: ChaseTrack, s: number): number {
  if (t.bank[0] === t.bank[1]) return (t.bank[0] * Math.PI) / 180;
  const a = bankProfile(t);
  const n = a.length;
  const x = (((s % t.len) + t.len) % t.len) * (n / t.len);
  const i = Math.floor(x) % n;
  const f = x - Math.floor(x);
  const k = (a[i] ?? 0) * (1 - f) + (a[(i + 1) % n] ?? 0) * f;
  return ((t.bank[0] + (t.bank[1] - t.bank[0]) * k) * Math.PI) / 180;
}
