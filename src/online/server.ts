/**
 * The crew boards' server side (Nolan, 2026-12-08: crew join codes, no login,
 * Vercel functions and Postgres). Pure apart from the database it's handed, so
 * tests run it on an in-memory Postgres (PGlite) and `api/chase.ts` on Neon.
 *
 * A player is a random id and a secret made on the device (the server keeps a
 * hash of the secret). A crew is a 6-letter code anyone can join. Every race
 * sends the player's Skill (six areas and overall) and personal best laps; the
 * board is the crew's members by Skill, and per track and series the crew's
 * fastest lap. Laps come from Pro and Legend races only. The weekly race
 * (`week.ts`) keeps each player's best finish of the week, shown per crew.
 */
import { createHash } from 'node:crypto';
import { cleanText, normalCode } from './shared.js';
import { beats, weekIndex, weekOpen } from './week.js';
import { paceTable, type RunCar, type RunDrive, type RunRecord } from '../chase/run-log.js';

export { cleanText, normalCode };

export interface Db {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export const AREAS = [
  'short',
  'intermediate',
  'superspeedway',
  'drafting',
  'racecraft',
  'restarts',
] as const;
export type Area = (typeof AREAS)[number];

/** Letters for crew codes: no 0/O or 1/I/L to mix up. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const NAME_MAX = 30;
export const CREW_NAME_MAX = 20;
/** Crews one player can be in, and players in one crew. */
export const MAX_CREWS = 5;
export const MAX_MEMBERS = 50;
/** Laps outside this range (seconds) are refused. */
export const LAP_MIN = 3;
export const LAP_MAX = 300;

export const SCHEMA = [
  `create table if not exists players (
    id text primary key,
    secret_hash text not null,
    name text not null,
    face int not null default 0,
    overall int not null default 0,
    areas jsonb not null default '{}'::jsonb,
    races int not null default 0,
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists crews (
    code text primary key,
    name text not null,
    created_by text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists crew_members (
    code text not null references crews(code) on delete cascade,
    player_id text not null references players(id) on delete cascade,
    joined_at timestamptz not null default now(),
    primary key (code, player_id)
  )`,
  `create table if not exists laps (
    player_id text not null references players(id) on delete cascade,
    series text not null,
    track text not null,
    time double precision not null,
    day text not null,
    source text not null,
    difficulty text not null,
    primary key (player_id, series, track)
  )`,
  `create table if not exists week_results (
    player_id text not null references players(id) on delete cascade,
    week int not null,
    finish int not null,
    field int not null,
    best_lap double precision not null,
    tries int not null,
    updated_at timestamptz not null default now(),
    primary key (player_id, week)
  )`,
  // The race log: every finished race from every device, for tuning the AI track by track.
  `create table if not exists runs (
    id bigserial primary key,
    device text not null,
    at timestamptz not null default now(),
    track text not null,
    level text not null,
    data text not null
  )`,
  // A race is posted lap by lap under one id: the newest copy replaces the last.
  `alter table runs add column if not exists run_id text`,
  `create unique index if not exists runs_device_run on runs (device, run_id)`,
];

const num = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 100) / 100)) : 0;
};
const RUN_ID_RE = /^[a-z0-9-]{6,40}$/;
const list = (v: unknown, max: number, lo: number, hi: number) =>
  (Array.isArray(v) ? v : []).slice(0, max).map((x) => num(x, lo, hi));
function cleanDrive(raw: unknown): RunDrive {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    sectors: num(d.sectors, 0, 128),
    v: list(d.v, 128, 0, 150),
    d: list(d.d, 128, -40, 40),
    gas: list(d.gas, 128, 0, 1),
    brake: list(d.brake, 128, 0, 1),
    aiV: list(d.aiV, 128, 0, 150),
    turns: (Array.isArray(d.turns) ? d.turns : []).slice(0, 40).map((u) => {
      const o = (u ?? {}) as Record<string, unknown>;
      return { you: num(o.you, 0, 150), ai: num(o.ai, 0, 150), brakeAt: num(o.brakeAt, 0, 500) };
    }),
    gasShare: num(d.gasShare, 0, 1),
    coastShare: num(d.coastShare, 0, 1),
    brakeShare: num(d.brakeShare, 0, 1),
    slide: num(d.slide, 0, 7200),
    grass: num(d.grass, 0, 7200),
    walls: num(d.walls, 0, 9999),
    places: list(d.places, 200, 1, FIELD_MAX),
    fps: num(d.fps, 0, 480),
    slow: num(d.slow, 0, 1),
  };
}
/** A posted run with every field checked and clamped, or null when it isn't one. */
export function cleanRun(raw: unknown): RunRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const track = String(r.track ?? '');
  const series = String(r.series ?? '');
  const level = String(r.level ?? '');
  const day = String(r.day ?? '');
  if (!SLUG_RE.test(track) || !SLUG_RE.test(series) || !DAY_RE.test(day)) return null;
  if (level !== 'rookie' && level !== 'pro' && level !== 'legend') return null;
  const where = ['quick', 'career', 'weekly'].includes(String(r.where)) ? String(r.where) : 'quick';
  const cars: RunCar[] = (Array.isArray(r.cars) ? r.cars : []).slice(0, FIELD_MAX).map((c) => {
    const o = (c ?? {}) as Record<string, unknown>;
    return {
      place: num(o.place, 1, FIELD_MAX),
      stars: num(o.stars, 0, 5),
      best: num(o.best, 0, 600),
      avg: num(o.avg, 0, 600),
      gap: num(o.gap, -3600, 3600),
    };
  });
  const id = RUN_ID_RE.test(String(r.id ?? '')) ? String(r.id) : '';
  const state = r.state === 'live' || r.state === 'quit' ? r.state : 'done';
  return {
    v: 1,
    id,
    state,
    lapsDone: num(r.lapsDone, 0, 500),
    day,
    track,
    series,
    level: level,
    where,
    ...(typeof r.build === 'string' && SLUG_RE.test(r.build) ? { build: r.build } : {}),
    laps: num(r.laps, 1, 500),
    field: num(r.field, 1, FIELD_MAX),
    start: num(r.start, 1, FIELD_MAX),
    finish: num(r.finish, 1, FIELD_MAX),
    time: num(r.time, 0, 7200),
    best: num(r.best, 0, 600),
    avg: num(r.avg, 0, 600),
    lapTimes: (Array.isArray(r.lapTimes) ? r.lapTimes : [])
      .slice(0, 200)
      .map((x) => num(x, 0, 600)),
    fieldBest: num(r.fieldBest, 0, 600),
    fieldMid: num(r.fieldMid, 0, 600),
    margin: num(r.margin, -3600, 3600),
    cautions: num(r.cautions, 0, 99),
    contacts: num(r.contacts, 0, 9999),
    damage: num(r.damage, 0, 100),
    cars,
    drive: cleanDrive(r.drive),
  };
}
/** How many of the newest runs the pace table reads. */
const PACE_RUNS = 3000;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

const ID_RE = /^[a-z0-9-]{16,64}$/;
const SECRET_RE = /^[A-Za-z0-9_-]{24,128}$/;
const SLUG_RE = /^[a-z0-9-]{1,40}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

let ready: Promise<void> | null = null;
/** Create the tables once per server instance. */
export function ensureSchema(db: Db): Promise<void> {
  ready ??= (async () => {
    for (const s of SCHEMA) await db.query(s);
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}
/** Tests make a fresh database each time. */
export function resetSchemaCache(): void {
  ready = null;
}

interface Auth {
  id: string;
  secret: string;
}

async function authed(db: Db, body: Record<string, unknown>): Promise<Auth> {
  const id = String(body.id ?? '');
  const secret = String(body.secret ?? '');
  if (!ID_RE.test(id) || !SECRET_RE.test(secret)) throw new ApiError(400, 'bad id');
  const { rows } = await db.query('select secret_hash from players where id = $1', [id]);
  const row = rows[0];
  if (!row) throw new ApiError(404, 'no player');
  if (row.secret_hash !== hash(secret)) throw new ApiError(403, 'wrong secret');
  return { id, secret };
}

function cleanAreas(v: unknown): Partial<Record<Area, number>> {
  const out: Partial<Record<Area, number>> = {};
  if (!v || typeof v !== 'object') return out;
  for (const k of AREAS) {
    const n = (v as Record<string, unknown>)[k];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 100) out[k] = Math.floor(n);
  }
  return out;
}

export interface LapIn {
  series: string;
  track: string;
  time: number;
  day: string;
  source: 'career' | 'quick';
  difficulty: 'pro' | 'legend';
}

function cleanLaps(v: unknown): LapIn[] {
  if (!Array.isArray(v)) return [];
  const out: LapIn[] = [];
  for (const l of v.slice(0, 400)) {
    if (!l || typeof l !== 'object') continue;
    const r = l as Record<string, unknown>;
    const time = Number(r.time);
    if (
      typeof r.series === 'string' &&
      SLUG_RE.test(r.series) &&
      typeof r.track === 'string' &&
      SLUG_RE.test(r.track) &&
      Number.isFinite(time) &&
      time >= LAP_MIN &&
      time <= LAP_MAX &&
      typeof r.day === 'string' &&
      DAY_RE.test(r.day) &&
      (r.source === 'career' || r.source === 'quick') &&
      (r.difficulty === 'pro' || r.difficulty === 'legend')
    )
      out.push({
        series: r.series,
        track: r.track,
        time,
        day: r.day,
        source: r.source,
        difficulty: r.difficulty,
      });
  }
  return out;
}

function newCode(rand: () => number): string {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}

export interface BoardRow {
  id: string;
  name: string;
  face: number;
  overall: number;
  areas: Partial<Record<Area, number>>;
  races: number;
}

export interface LapRecord {
  series: string;
  track: string;
  time: number;
  day: string;
  source: string;
  id: string;
  name: string;
}

/** A member's best finish in a week's race. */
export interface WeekRow {
  id: string;
  name: string;
  face: number;
  finish: number;
  field: number;
  bestLap: number;
  tries: number;
}

export interface Board {
  code: string;
  name: string;
  members: BoardRow[];
  /** Every member's best lap per track and series, fastest first. */
  laps: LapRecord[];
  /** The weekly race: this week's best finishes, best first, and last week's winner. */
  week: { index: number; rows: WeekRow[]; last: WeekRow | null };
}

/** Finish limits for a weekly result. */
export const FIELD_MAX = 60;
export const TRIES_MAX = 10_000;

/** A crew record set by this sync: whose it beat, if anyone's. */
export interface NewRecord {
  code: string;
  crew: string;
  series: string;
  track: string;
  time: number;
  beat: { name: string; time: number } | null;
}

async function weekRows(db: Db, code: string, week: number): Promise<WeekRow[]> {
  return (
    await db.query(
      `select p.id, p.name, p.face, w.finish, w.field, w.best_lap, w.tries
       from week_results w join crew_members m on m.player_id = w.player_id and m.code = $1
       join players p on p.id = w.player_id
       where w.week = $2
       order by w.finish asc, case when w.best_lap > 0 then w.best_lap else 1e9 end asc,
         w.updated_at asc`,
      [code, week],
    )
  ).rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    face: Number(r.face),
    finish: Number(r.finish),
    field: Number(r.field),
    bestLap: Number(r.best_lap),
    tries: Number(r.tries),
  }));
}

async function crewBoard(db: Db, code: string, now: number): Promise<Board> {
  const crew = (await db.query('select code, name from crews where code = $1', [code])).rows[0];
  if (!crew) throw new ApiError(404, 'no crew');
  const members = (
    await db.query(
      `select p.id, p.name, p.face, p.overall, p.areas, p.races
       from crew_members m join players p on p.id = m.player_id
       where m.code = $1 order by p.overall desc, p.races desc, p.name`,
      [code],
    )
  ).rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    face: Number(r.face),
    overall: Number(r.overall),
    areas: (typeof r.areas === 'string' ? JSON.parse(r.areas) : r.areas) as BoardRow['areas'],
    races: Number(r.races),
  }));
  const laps = (
    await db.query(
      `select l.series, l.track, l.time, l.day, l.source, p.id, p.name
       from laps l join crew_members m on m.player_id = l.player_id and m.code = $1
       join players p on p.id = l.player_id
       order by l.series, l.track, l.time asc, l.day asc`,
      [code],
    )
  ).rows.map((r) => ({
    series: String(r.series),
    track: String(r.track),
    time: Number(r.time),
    day: String(r.day),
    source: String(r.source),
    id: String(r.id),
    name: String(r.name),
  }));
  const index = weekIndex(now);
  const rows = await weekRows(db, code, index);
  const last = (await weekRows(db, code, index - 1))[0] ?? null;
  return { code, name: String(crew.name), members, laps, week: { index, rows, last } };
}

async function crewsOf(db: Db, id: string): Promise<string[]> {
  return (
    await db.query('select code from crew_members where player_id = $1 order by joined_at', [id])
  ).rows.map((r) => String(r.code));
}

/**
 * Run one API call. `op` picks it; the body is the parsed JSON. Returns the
 * JSON to send back, or throws an ApiError.
 */
export async function handle(
  db: Db,
  op: string,
  body: Record<string, unknown>,
  rand: () => number = Math.random,
  now: number = Date.now(),
): Promise<unknown> {
  await ensureSchema(db);
  switch (op) {
    // Make or update a player: the first call with a new id registers it.
    case 'hello': {
      const id = String(body.id ?? '');
      const secret = String(body.secret ?? '');
      if (!ID_RE.test(id) || !SECRET_RE.test(secret)) throw new ApiError(400, 'bad id');
      const name = cleanText(body.name, NAME_MAX) || 'Driver';
      const face = Math.max(0, Math.min(47, Math.floor(Number(body.face) || 0)));
      const old = (await db.query('select secret_hash from players where id = $1', [id])).rows[0];
      if (old && old.secret_hash !== hash(secret)) throw new ApiError(403, 'wrong secret');
      if (old) {
        await db.query('update players set name = $2, face = $3 where id = $1', [id, name, face]);
      } else {
        await db.query(
          'insert into players (id, secret_hash, name, face) values ($1, $2, $3, $4)',
          [id, hash(secret), name, face],
        );
      }
      return { ok: true, crews: await crewsOf(db, id) };
    }
    case 'create-crew': {
      const me = await authed(db, body);
      const mine = await crewsOf(db, me.id);
      if (mine.length >= MAX_CREWS) throw new ApiError(409, 'too many crews');
      const name = cleanText(body.name, CREW_NAME_MAX) || 'Crew';
      for (let tries = 0; tries < 8; tries++) {
        const code = newCode(rand);
        const taken = (await db.query('select 1 from crews where code = $1', [code])).rows[0];
        if (taken) continue;
        await db.query('insert into crews (code, name, created_by) values ($1, $2, $3)', [
          code,
          name,
          me.id,
        ]);
        await db.query('insert into crew_members (code, player_id) values ($1, $2)', [code, me.id]);
        return crewBoard(db, code, now);
      }
      throw new ApiError(500, 'no code');
    }
    case 'join-crew': {
      const me = await authed(db, body);
      const code = normalCode(body.code);
      if (code.length !== CODE_LENGTH) throw new ApiError(400, 'bad code');
      const crew = (await db.query('select code from crews where code = $1', [code])).rows[0];
      if (!crew) throw new ApiError(404, 'no crew');
      const mine = await crewsOf(db, me.id);
      if (!mine.includes(code)) {
        if (mine.length >= MAX_CREWS) throw new ApiError(409, 'too many crews');
        const n = Number(
          (await db.query('select count(*) as n from crew_members where code = $1', [code])).rows[0]
            ?.n ?? 0,
        );
        if (n >= MAX_MEMBERS) throw new ApiError(409, 'crew full');
        await db.query('insert into crew_members (code, player_id) values ($1, $2)', [code, me.id]);
      }
      return crewBoard(db, code, now);
    }
    case 'leave-crew': {
      const me = await authed(db, body);
      const code = normalCode(body.code);
      await db.query('delete from crew_members where code = $1 and player_id = $2', [code, me.id]);
      return { ok: true, crews: await crewsOf(db, me.id) };
    }
    // After a race: the Skill and personal bests. Returns crew records it set.
    case 'sync': {
      const me = await authed(db, body);
      const areas = cleanAreas(body.areas);
      const vals = Object.values(areas);
      const overall = vals.length ? Math.floor(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
      const races = Math.max(0, Math.min(1e6, Math.floor(Number(body.races) || 0)));
      await db.query(
        'update players set areas = $2, overall = $3, races = $4, updated_at = now() where id = $1',
        [me.id, JSON.stringify(areas), overall, races],
      );
      const records: NewRecord[] = [];
      const crews = await crewsOf(db, me.id);
      for (const lap of cleanLaps(body.laps)) {
        const mine = (
          await db.query(
            'select time from laps where player_id = $1 and series = $2 and track = $3',
            [me.id, lap.series, lap.track],
          )
        ).rows[0];
        if (mine && Number(mine.time) <= lap.time) continue;
        // The crew's best before this lap, per crew.
        for (const code of crews) {
          const best = (
            await db.query(
              `select l.time, p.name, p.id, c.name as crew from laps l
               join crew_members m on m.player_id = l.player_id and m.code = $1
               join players p on p.id = l.player_id join crews c on c.code = m.code
               where l.series = $2 and l.track = $3 order by l.time asc limit 1`,
              [code, lap.series, lap.track],
            )
          ).rows[0];
          if (best && Number(best.time) <= lap.time) continue;
          const crewName =
            best?.crew ??
            (await db.query('select name from crews where code = $1', [code])).rows[0]?.name;
          records.push({
            code,
            crew: String(crewName ?? ''),
            series: lap.series,
            track: lap.track,
            time: lap.time,
            beat:
              best && best.id !== me.id
                ? { name: String(best.name), time: Number(best.time) }
                : null,
          });
        }
        await db.query(
          `insert into laps (player_id, series, track, time, day, source, difficulty)
           values ($1, $2, $3, $4, $5, $6, $7)
           on conflict (player_id, series, track) do update
           set time = excluded.time, day = excluded.day, source = excluded.source,
               difficulty = excluded.difficulty`,
          [me.id, lap.series, lap.track, lap.time, lap.day, lap.source, lap.difficulty],
        );
      }
      return { ok: true, records };
    }
    case 'board': {
      const me = await authed(db, body);
      const codes = await crewsOf(db, me.id);
      const boards: Board[] = [];
      for (const code of codes) boards.push(await crewBoard(db, code, now));
      return { boards };
    }
    // A weekly race result: kept if it beats your best this week.
    case 'week': {
      const me = await authed(db, body);
      const week = Math.floor(Number(body.week));
      if (!Number.isFinite(week) || !weekOpen(week, now)) throw new ApiError(409, 'week over');
      const field = Math.floor(Number(body.field));
      const finish = Math.floor(Number(body.finish));
      const lap = Number(body.bestLap);
      const tries = Math.floor(Number(body.tries));
      if (
        !(field >= 2 && field <= FIELD_MAX) ||
        !(finish >= 1 && finish <= field) ||
        !(lap === 0 || (lap >= LAP_MIN && lap <= LAP_MAX)) ||
        !(tries >= 1 && tries <= TRIES_MAX)
      )
        throw new ApiError(400, 'bad result');
      const old = (
        await db.query(
          'select finish, field, best_lap, tries from week_results where player_id = $1 and week = $2',
          [me.id, week],
        )
      ).rows[0];
      const mine = { finish, field, bestLap: lap };
      const was = old
        ? { finish: Number(old.finish), field: Number(old.field), bestLap: Number(old.best_lap) }
        : null;
      const best = beats(mine, was) ? mine : (was ?? mine);
      await db.query(
        `insert into week_results (player_id, week, finish, field, best_lap, tries)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (player_id, week) do update
         set finish = excluded.finish, field = excluded.field, best_lap = excluded.best_lap,
             tries = excluded.tries, updated_at = case when $7 then now()
               else week_results.updated_at end`,
        [
          me.id,
          week,
          best.finish,
          best.field,
          best.bestLap,
          Math.max(tries, Number(old?.tries ?? 0)),
          best === mine,
        ],
      );
      const boards: Board[] = [];
      for (const code of await crewsOf(db, me.id)) boards.push(await crewBoard(db, code, now));
      return { boards };
    }
    // A finished race for the race log. No sign-in: the device id only groups one player's runs.
    case 'run': {
      const device = String(body.device ?? '');
      if (!ID_RE.test(device)) throw new ApiError(400, 'bad id');
      const run = cleanRun(body.run);
      if (!run) throw new ApiError(400, 'bad run');
      await db.query(
        `insert into runs (device, run_id, track, level, data) values ($1, $2, $3, $4, $5)
         on conflict (device, run_id) do update set data = excluded.data, at = now()`,
        [device, run.id || null, run.track, run.level, JSON.stringify(run)],
      );
      return { ok: true };
    }
    // The race log read back: pace by track and difficulty, and the newest runs.
    case 'pace': {
      const { rows } = await db.query('select data from runs order by id desc limit $1', [
        PACE_RUNS,
      ]);
      const runs = rows
        .map((r) => cleanRun(JSON.parse(String(r.data)) as unknown))
        .filter((r): r is RunRecord => r !== null);
      return { count: runs.length, table: paceTable(runs), latest: runs.slice(0, 40) };
    }
    default:
      throw new ApiError(404, 'no such call');
  }
}
