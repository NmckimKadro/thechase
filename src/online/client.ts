/**
 * The game's side of the crew boards: who you are online (a random id and
 * secret made on this device, no login), the crews you're in, the last boards
 * fetched (kept so the start screen shows them offline), and the calls to
 * `/api/chase`. Every call fails soft: offline, the game carries on and the
 * next race syncs again.
 */
import type { KeyValueStore } from '../game/settings';
import type { SkillProfile } from '../skill/skill';
import type { RunRecord } from '../chase/run-log';
import type { Board, NewRecord } from './server';
import { beats, type WeekResult } from './week';

export type { Board, BoardRow, LapRecord, NewRecord, WeekRow } from './server';

/** Your best in a week's race on this device, and whether the server has it. */
export interface WeekBest extends WeekResult {
  week: number;
  tries: number;
  posted: boolean;
}

export const ONLINE_KEY = 'thechase.online.v1';
/** The live game; the phone apps call it from their own origin. */
export const LIVE_ORIGIN = 'https://thechase-neon.vercel.app';

export interface Online {
  id: string;
  secret: string;
  /** Your name on the boards. */
  name: string;
  face: number;
  /** Crew codes, the first one shown on the start screen. */
  crews: string[];
  /** The boards from the last fetch, and when (ms since 1970), or 0. */
  boards: Board[];
  fetchedAt: number;
  /** True once the server knows this player. */
  registered: boolean;
  /** Your best in the weekly race, or null before you've run this week's. */
  week: WeekBest | null;
}

function token(bytes: number): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function newOnline(): Online {
  return {
    id: `p-${token(12)}`,
    secret: token(24),
    name: '',
    face: 0,
    crews: [],
    boards: [],
    fetchedAt: 0,
    registered: false,
    week: null,
  };
}

export function loadOnline(store: KeyValueStore | null): Online {
  const fresh = newOnline();
  if (!store) return fresh;
  try {
    const raw = JSON.parse(store.getItem(ONLINE_KEY) || 'null') as Partial<Online> | null;
    if (!raw || typeof raw.id !== 'string' || typeof raw.secret !== 'string') return fresh;
    return {
      id: raw.id,
      secret: raw.secret,
      name: typeof raw.name === 'string' ? raw.name : '',
      face: typeof raw.face === 'number' ? raw.face : 0,
      crews: Array.isArray(raw.crews) ? raw.crews.filter((c) => typeof c === 'string') : [],
      boards: Array.isArray(raw.boards) ? raw.boards : [],
      fetchedAt: typeof raw.fetchedAt === 'number' ? raw.fetchedAt : 0,
      registered: raw.registered === true,
      week: validWeek(raw.week),
    };
  } catch {
    return fresh;
  }
}

function validWeek(v: unknown): WeekBest | null {
  if (!v || typeof v !== 'object') return null;
  const w = v as Partial<WeekBest>;
  const nums = [w.week, w.finish, w.field, w.bestLap, w.tries];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return {
    week: w.week as number,
    finish: w.finish as number,
    field: w.field as number,
    bestLap: w.bestLap as number,
    tries: w.tries as number,
    posted: w.posted === true,
  };
}

/** Add a weekly race run: one more try, and the best kept. */
export function addWeekRun(o: Online, week: number, run: WeekResult): Online {
  const old = o.week && o.week.week === week ? o.week : null;
  const tries = (old?.tries ?? 0) + 1;
  const best = !old || beats(run, old) ? run : old;
  return {
    ...o,
    week: {
      week,
      finish: best.finish,
      field: best.field,
      bestLap: best.bestLap,
      tries,
      posted: false,
    },
  };
}

export function saveOnline(store: KeyValueStore | null, o: Online): void {
  if (!store) return;
  try {
    store.setItem(ONLINE_KEY, JSON.stringify(o));
  } catch {
    // Full or blocked storage: the boards just aren't cached.
  }
}

/** Where the API lives: this site on the web, the live site from the phone apps. */
export function apiBase(): string {
  const env = import.meta.env.VITE_API_BASE as string | undefined;
  if (env) return env;
  const { protocol, hostname } = location;
  const native = protocol === 'capacitor:' || (hostname === 'localhost' && protocol === 'https:');
  return native ? LIVE_ORIGIN : location.origin;
}

export class OnlineError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(op: string, body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/chase?op=${op}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new OnlineError(0, 'offline');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new OnlineError(res.status, data.error ?? 'error');
  return data as T;
}

const auth = (o: Online) => ({ id: o.id, secret: o.secret });

/** Tell the server who you are (first time, or after a name or face change). */
export async function hello(o: Online): Promise<Online> {
  const r = await call<{ crews: string[] }>('hello', { ...auth(o), name: o.name, face: o.face });
  return { ...o, registered: true, crews: r.crews };
}

export async function createCrew(o: Online, name: string): Promise<Online> {
  const me = o.registered ? o : await hello(o);
  const board = await call<Board>('create-crew', { ...auth(me), name });
  return withBoard({ ...me, crews: [...me.crews, board.code] }, board);
}

export async function joinCrew(o: Online, code: string): Promise<Online> {
  const me = o.registered ? o : await hello(o);
  const board = await call<Board>('join-crew', { ...auth(me), code });
  const crews = me.crews.includes(board.code) ? me.crews : [...me.crews, board.code];
  return withBoard({ ...me, crews }, board);
}

export async function leaveCrew(o: Online, code: string): Promise<Online> {
  const r = await call<{ crews: string[] }>('leave-crew', { ...auth(o), code });
  return { ...o, crews: r.crews, boards: o.boards.filter((b) => b.code !== code) };
}

function withBoard(o: Online, board: Board): Online {
  const boards = [...o.boards.filter((b) => b.code !== board.code), board];
  boards.sort((a, b) => o.crews.indexOf(a.code) - o.crews.indexOf(b.code));
  return { ...o, boards, fetchedAt: Date.now() };
}

/** Fetch every crew's board. */
export async function fetchBoards(o: Online): Promise<Online> {
  const r = await call<{ boards: Board[] }>('board', auth(o));
  return { ...o, boards: r.boards, crews: r.boards.map((b) => b.code), fetchedAt: Date.now() };
}

/** Send the Skill and personal bests after a race. Returns crew records set. */
export async function syncSkill(o: Online, skill: SkillProfile): Promise<NewRecord[]> {
  const areas: Record<string, number> = {};
  for (const [k, a] of Object.entries(skill.areas)) if (a) areas[k] = Math.floor(a.rating);
  const laps = Object.entries(skill.laps).map(([key, l]) => {
    const [series, track] = key.split(':');
    return { series, track, time: l.time, day: l.date, source: l.where, difficulty: l.difficulty };
  });
  const r = await call<{ records: NewRecord[] }>('sync', {
    ...auth(o),
    areas,
    races: skill.races,
    laps,
  });
  return r.records;
}

/** Post a finished race to the race log. Needs no crew or sign-in. */
export async function postRun(o: Online, run: RunRecord): Promise<void> {
  await call('run', { device: o.id, run });
}

/** Send your weekly race best. Returns the boards with it on. */
export async function postWeek(o: Online): Promise<Online> {
  const w = o.week;
  if (!w) return o;
  const r = await call<{ boards: Board[] }>('week', {
    ...auth(o),
    week: w.week,
    finish: w.finish,
    field: w.field,
    bestLap: w.bestLap,
    tries: w.tries,
  });
  return {
    ...o,
    week: { ...w, posted: true },
    boards: r.boards,
    crews: r.boards.map((b) => b.code),
    fetchedAt: Date.now(),
  };
}
