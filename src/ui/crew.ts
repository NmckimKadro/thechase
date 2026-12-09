/**
 * Words and rows for the crew boards (start screen, Crew and Leaderboards
 * screens). Pure: reads the boards the server sent and your Skill profile.
 */
import { RATING_KEYS, type RatingKey } from '../career/driver';
import { seriesById } from '../data/ladder';
import { trackById } from '../data/tracks';
import type { Board, BoardRow, LapRecord, NewRecord } from '../online/server';
import type { SkillProfile } from '../skill/skill';
import { RATING_LABELS } from './hub';
import { placeName, seriesShort } from './schedule';
import type { RecordBanner } from './skill-words';

export interface CrewRow {
  rank: number;
  id: string;
  name: string;
  face: number;
  /** Your best area: "Short tracks 92", or '' before a rated race. */
  chip: string;
  overall: number;
  me: boolean;
  /** A gap in the ranks before this row (you, below the top rows). */
  gapBefore: boolean;
}

/** Short area names for the chips, so the names keep their room. */
const CHIP_LABELS: Record<RatingKey, string> = {
  short: 'Short',
  intermediate: 'Intermediate',
  superspeedway: 'Superspeedway',
  drafting: 'Drafting',
  racecraft: 'Racecraft',
  restarts: 'Restarts',
};

/** The best area of a board row, for its chip. */
export function bestChip(areas: Partial<Record<RatingKey, number>>): string {
  let best: RatingKey | null = null;
  for (const k of RATING_KEYS) {
    const v = areas[k];
    if (v !== undefined && (best === null || v > (areas[best] ?? 0))) best = k;
  }
  return best ? `${CHIP_LABELS[best]} ${areas[best]}` : '';
}

/** The top `max` rows, with you in the last spot when you're further down. */
export function crewRows(board: Board, myId: string, max = 5): CrewRow[] {
  const all = board.members.map((m: BoardRow, i): CrewRow => ({
    rank: i + 1,
    id: m.id,
    name: m.name,
    face: m.face,
    chip: bestChip(m.areas),
    overall: m.overall,
    me: m.id === myId,
    gapBefore: false,
  }));
  if (all.length <= max) return all;
  const top = all.slice(0, max);
  if (top.some((r) => r.me)) return top;
  const mine = all.find((r) => r.me);
  if (!mine) return top;
  return [...top.slice(0, max - 1), { ...mine, gapBefore: true }];
}

/** A page of the whole crew, for Leaderboards. */
export function crewPage(board: Board, myId: string, page: number, per = 6): CrewRow[] {
  return crewRows(board, myId, board.members.length).slice(page * per, page * per + per);
}

/** Your own Skill, for the start screen before you're in a crew. */
export function skillCard(profile: SkillProfile): {
  overall: number | null;
  rows: { label: string; value: string }[];
} {
  const rated = RATING_KEYS.filter((k) => profile.areas[k]);
  const overall = rated.length
    ? Math.floor(rated.reduce((a, k) => a + (profile.areas[k]?.rating ?? 0), 0) / rated.length)
    : null;
  return {
    overall,
    rows: RATING_KEYS.map((k) => {
      const a = profile.areas[k];
      return { label: RATING_LABELS[k], value: a ? String(Math.floor(a.rating)) : '–' };
    }),
  };
}

/** The tracks and series a crew has laps at, for the Leaderboards picker. */
export function lapBoards(board: Board): { series: string; track: string }[] {
  const seen = new Map<string, { series: string; track: string }>();
  for (const l of board.laps)
    seen.set(`${l.series}:${l.track}`, { series: l.series, track: l.track });
  return [...seen.values()].sort(
    (a, b) =>
      trackById(a.track).name.localeCompare(trackById(b.track).name) ||
      seriesOrder(a.series) - seriesOrder(b.series),
  );
}

const ORDER = ['regional', 'truck', 'national', 'premier'];
function seriesOrder(id: string): number {
  const i = ORDER.indexOf(id);
  return i < 0 ? ORDER.length : i;
}

export interface LapRow {
  rank: number;
  name: string;
  time: string;
  /** "+0.07" behind the leader, or '' for the leader. */
  gap: string;
  /** "Dec 9, Career". */
  when: string;
  me: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortDate(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return m && d ? `${MONTHS[m - 1]} ${d}` : day;
}

/** One track and series: every member's best lap, fastest first. */
export function lapRows(board: Board, series: string, track: string, myId: string): LapRow[] {
  const laps = board.laps
    .filter((l: LapRecord) => l.series === series && l.track === track)
    .sort((a, b) => a.time - b.time);
  const best = laps[0]?.time ?? 0;
  return laps.map((l, i) => ({
    rank: i + 1,
    name: l.name,
    time: l.time.toFixed(2),
    gap: i === 0 ? '' : `+${(l.time - best).toFixed(2)}`,
    when: `${shortDate(l.day)}, ${l.source === 'career' ? 'Career' : 'Quick race'}`,
    me: l.id === myId,
  }));
}

/** "Sunflower Speedway, Premier" for the picker. */
export function lapTitle(series: string, track: string): { track: string; series: string } {
  const s = seriesById(series);
  return {
    track: placeName(trackById(track).name),
    series: s ? `${seriesShort(s)} Series` : series,
  };
}

/** The banner for a crew record just set (the first one, if several crews). */
export function crewRecordBanner(records: NewRecord[]): RecordBanner | null {
  const r = records[0];
  if (!r) return null;
  const place = trackById(r.track).name;
  const beat = r.beat ? ` Beat ${r.beat.name} by ${(r.beat.time - r.time).toFixed(2)}.` : '';
  return {
    title: 'New crew track record',
    line: `${place}.${beat || ` Fastest in ${r.crew || 'your crew'}.`}`,
    time: r.time.toFixed(2),
  };
}

/** "Updated 5 min ago" under the board, or the offline note. */
export function boardAge(fetchedAt: number, now: number, offline: boolean): string {
  if (fetchedAt <= 0) return offline ? 'Offline' : '';
  const min = Math.floor((now - fetchedAt) / 60000);
  const age = min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`;
  return offline ? `Offline, from ${age}` : `Updated ${age}`;
}
