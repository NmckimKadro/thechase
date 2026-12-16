/**
 * The race log: what each race says about your pace against the field, so the
 * AI can be tuned track by track from real runs (Nolan, Dec 11). Pure: the
 * game adds the day, keeps the last runs on the device and posts each one.
 */
import type { Difficulty } from '../sim';
import type { ChaseRace } from './sim';

/**
 * The lap is cut into this many equal pieces from the start line. It lives
 * here because the server function loads this file: nothing in it may import
 * the sim at run time (types only).
 */
export const SECTORS = 64;

export interface RunCar {
  /** Where it finished, its stars, its best and average green lap, and seconds behind you at your flag (negative: ahead). */
  place: number;
  stars: number;
  best: number;
  avg: number;
  gap: number;
}
/** How the race was driven (trace.ts). Speeds are m/s; sector lists run round the lap from the start line. */
export interface RunDrive {
  sectors: number;
  /** Your best lap: speed, meters outside the centerline, and the share of each sector on full gas and on the brake. */
  v: number[];
  d: number[];
  gas: number[];
  brake: number[];
  /** The fastest AI lap's speed by sector. */
  aiV: number[];
  /** Each turn: your slowest speed and the fastest AI's on your best laps, and how far before it you braked (0: no brake). */
  turns: { you: number; ai: number; brakeAt: number }[];
  /** Shares of green time on full gas, coasting and braking; seconds sliding and on the grass; wall hits. */
  gasShare: number;
  coastShare: number;
  brakeShare: number;
  slide: number;
  grass: number;
  walls: number;
  /** Your place at the end of each lap. */
  places: number[];
  /** Frames a second on the device: the average, and the share of frames slower than 45 a second. */
  fps: number;
  slow: number;
}
export interface ViewStats {
  fps: number;
  slow: number;
}
export interface RunRecord {
  v: 1;
  /** One id per race, so a race posted lap by lap is one row; live while racing, quit when left early. */
  id: string;
  state: 'live' | 'quit' | 'done';
  lapsDone: number;
  day: string;
  track: string;
  series: string;
  level: Difficulty;
  /** quick, career or weekly. */
  where: string;
  /** The build that ran it (the commit's short id), so a log from an old copy of the game shows. */
  build?: string;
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
  drive: RunDrive;
}

export interface RunMeta {
  id: string;
  state: 'live' | 'quit' | 'done';
  view?: ViewStats;
  day: string;
  series: string;
  level: Difficulty;
  where: string;
  build?: string;
  start: number;
  /** Stars by car number. */
  stars: (num: string) => number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;

function driveOf(race: ChaseRace, view: ViewStats | undefined): RunDrive {
  const tr = race.trace;
  const p = race.player;
  const mine = tr.cars[p.i]?.best ?? null;
  // The AI car with the fastest lap.
  let ai: (typeof tr.cars)[number]['best'] = null;
  let aiLap = Infinity;
  for (const c of race.cars)
    if (c !== p && c.best > 0 && c.best < aiLap) {
      aiLap = c.best;
      ai = tr.cars[c.i]?.best ?? null;
    }
  const share = (x: number) => r2(x / Math.max(tr.greenT, 1e-6));
  return {
    sectors: SECTORS,
    v: (mine?.v ?? []).map(r1),
    d: (tr.best?.d ?? []).map(r1),
    gas: (tr.best?.gas ?? []).map(r2),
    brake: (tr.best?.brake ?? []).map(r2),
    aiV: (ai?.v ?? []).map(r1),
    turns: race.t.turns.map((_, i) => ({
      you: r1(mine?.turn[i] ?? 0),
      ai: r1(ai?.turn[i] ?? 0),
      brakeAt: Math.round(tr.best?.brakeAt[i] ?? 0),
    })),
    gasShare: share(tr.gasT),
    coastShare: share(tr.coastT),
    brakeShare: share(tr.brakeT),
    slide: r1(tr.slideT),
    grass: r1(tr.grassT),
    walls: tr.walls,
    places: tr.places.slice(0, 200),
    fps: Math.round(view?.fps ?? 0),
    slow: r2(view?.slow ?? 0),
  };
}
const mid = (xs: number[]) => {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return s.length ? (s[Math.floor(s.length / 2)] ?? 0) : 0;
};

/** The record of a race: finished, left early, or still running (posted lap by lap). */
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
  const aiBests = cars.map((c) => c.best).filter((b) => b > 0);
  return {
    v: 1,
    id: meta.id,
    state: meta.state,
    lapsDone: Math.min(race.laps, p.lap),
    day: meta.day,
    track: race.t.id,
    series: meta.series,
    level: meta.level,
    where: meta.where,
    ...(meta.build ? { build: meta.build } : {}),
    laps: race.laps,
    field: race.n,
    start: meta.start,
    finish,
    // From the first green: a restart moves greenAt.
    time: r2((p.done ? p.finishTime : race.time) - race.startAt),
    best: r2(st.bestLap),
    avg: r2(p.lapN ? p.lapSum / p.lapN : 0),
    lapTimes: st.laps.map(r2),
    fieldBest: r2(aiBests.length ? Math.min(...aiBests) : 0),
    fieldMid: r2(mid(cars.map((c) => c.best))),
    margin: r2(margin),
    cautions: st.cautions,
    contacts: st.contacts,
    damage: Math.round(p.damage),
    cars,
    drive: driveOf(race, meta.view),
  };
}

export const RUN_LOG_MAX = 60;
/** The log with a run added (or its earlier, live copy replaced), newest last, capped. */
export function addRun(log: readonly RunRecord[], run: RunRecord): RunRecord[] {
  return [...log.filter((r) => r.id !== run.id), run].slice(-RUN_LOG_MAX);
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
  /** Averages: your best lap less the field's best, less the middle car's; the margin and finish of finished races. */
  vsBest: number;
  vsMid: number;
  margin: number;
  finish: number;
  /** Averages: share of green time on full gas and braking, seconds sliding a race, and your slowest speed less the fastest AI's over the turns (m/s). */
  gas: number;
  brake: number;
  slide: number;
  turns: number;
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
        margin: avg(rs.filter((r) => r.state === 'done').map((r) => r.margin)),
        finish: avg(rs.filter((r) => r.state === 'done').map((r) => r.finish)),
        gas: avg(rs.map((r) => r.drive.gasShare)),
        brake: avg(rs.map((r) => r.drive.brakeShare)),
        slide: avg(rs.map((r) => r.drive.slide)),
        turns: avg(
          rs.flatMap((r) =>
            r.drive.turns.filter((u) => u.you > 0 && u.ai > 0).map((u) => u.you - u.ai),
          ),
        ),
      };
    })
    .sort((a, b) => a.track.localeCompare(b.track) || a.level.localeCompare(b.level));
}
