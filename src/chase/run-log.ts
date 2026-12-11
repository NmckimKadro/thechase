/**
 * The race log: what each race says about your pace against the field, so the
 * AI can be tuned track by track from real runs (Nolan, Dec 11). Pure: the
 * game adds the day, keeps the last runs on the device and posts each one.
 */
import type { Difficulty } from '../sim';
import type { ChaseRace } from './sim';

export interface RunCar {
  /** Where it finished, its stars, its best and average green lap, and seconds behind you at your flag (negative: ahead). */
  place: number;
  stars: number;
  best: number;
  avg: number;
  gap: number;
}
export interface RunRecord {
  v: 1;
  day: string;
  track: string;
  series: string;
  level: Difficulty;
  /** quick, career or weekly. */
  where: string;
  laps: number;
  field: number;
  start: number;
  finish: number;
  /** Your race time, best and average green lap, and every lap. */
  time: number;
  best: number;
  avg: number;
  lapTimes: number[];
  /** The fastest AI lap, and the middle AI car's best lap. */
  fieldBest: number;
  fieldMid: number;
  /** Seconds to the winner (you won: seconds back to second, as a negative number). */
  margin: number;
  cautions: number;
  contacts: number;
  damage: number;
  cars: RunCar[];
}

export interface RunMeta {
  day: string;
  series: string;
  level: Difficulty;
  where: string;
  start: number;
  /** Stars by car number. */
  stars: (num: string) => number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const mid = (xs: number[]) => {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return s.length ? (s[Math.floor(s.length / 2)] ?? 0) : 0;
};

/** The record of a finished race. */
export function runOf(race: ChaseRace, meta: RunMeta): RunRecord {
  const p = race.player;
  const st = race.stats;
  // Seconds between a car and you when you took the flag.
  const gapOf = (c: (typeof race.cars)[number]) =>
    c.done && c !== p
      ? c.finishTime - p.finishTime
      : (p.prog - c.prog) / Math.max(c.v, race.t.vmax * 0.4);
  const cars: RunCar[] = race.order
    .filter((c) => c !== p)
    .map((c) => ({
      place: race.order.indexOf(c) + 1,
      stars: meta.stars(c.num),
      best: r2(c.best),
      avg: r2(c.lapN ? c.lapSum / c.lapN : 0),
      gap: r2(gapOf(c)),
    }));
  const finish = race.order.indexOf(p) + 1;
  const winner = race.order[0];
  const second = race.order[1];
  const margin = finish === 1 ? (second ? -gapOf(second) : 0) : winner ? -gapOf(winner) : 0;
  return {
    v: 1,
    day: meta.day,
    track: race.t.id,
    series: meta.series,
    level: meta.level,
    where: meta.where,
    laps: race.laps,
    field: race.n,
    start: meta.start,
    finish,
    time: r2(race.time - race.greenAt),
    best: r2(st.bestLap),
    avg: r2(p.lapN ? p.lapSum / p.lapN : 0),
    lapTimes: st.laps.map(r2),
    fieldBest: r2(Math.min(...cars.map((c) => c.best).filter((b) => b > 0), Infinity) || 0),
    fieldMid: r2(mid(cars.map((c) => c.best))),
    margin: r2(margin),
    cautions: st.cautions,
    contacts: st.contacts,
    damage: Math.round(p.damage),
    cars,
  };
}

export const RUN_LOG_MAX = 60;
/** The log with a run added, newest last, capped. */
export function addRun(log: readonly RunRecord[], run: RunRecord): RunRecord[] {
  return [...log, run].slice(-RUN_LOG_MAX);
}

/** The results screen's pace line: your best lap against the field's, and the margin. */
export function paceLine(run: RunRecord): string {
  if (run.best <= 0 || run.fieldBest <= 0) return '';
  const d = run.best - run.fieldBest;
  const lap =
    Math.abs(d) < 0.005
      ? 'Best lap matched the field’s best'
      : `Best lap ${Math.abs(d).toFixed(2)}s ${d < 0 ? 'quicker' : 'slower'} than the field’s best`;
  const m =
    run.finish === 1
      ? `won by ${Math.abs(run.margin).toFixed(1)}s`
      : `${Math.abs(run.margin).toFixed(1)}s behind the winner`;
  return `${lap}, ${m}.`;
}

export interface PaceRow {
  track: string;
  level: string;
  runs: number;
  /** Averages: your best lap less the field's best, less the middle car's, the margin and the finish. */
  vsBest: number;
  vsMid: number;
  margin: number;
  finish: number;
}
/** Runs grouped by track and difficulty: how far ahead of the field you are at each. */
export function paceTable(log: readonly RunRecord[]): PaceRow[] {
  const groups = new Map<string, RunRecord[]>();
  for (const r of log) {
    if (r.best <= 0 || r.fieldBest <= 0) continue;
    const k = `${r.track}|${r.level}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const avg = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length));
  return [...groups.entries()]
    .map(([k, rs]) => {
      const [track = '', level = ''] = k.split('|');
      return {
        track,
        level,
        runs: rs.length,
        vsBest: avg(rs.map((r) => r.best - r.fieldBest)),
        vsMid: avg(rs.map((r) => r.best - r.fieldMid)),
        margin: avg(rs.map((r) => r.margin)),
        finish: avg(rs.map((r) => r.finish)),
      };
    })
    .sort((a, b) => a.track.localeCompare(b.track) || a.level.localeCompare(b.level));
}
