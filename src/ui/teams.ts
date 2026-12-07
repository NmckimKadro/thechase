/**
 * The team board's words, kept pure for tests: groups by series, the tag on
 * each row, the contract line and the sign button. `hub-view.ts` draws it.
 */
import { TIER_NAMES, type TeamRow } from '../career/contracts';
import { money } from '../data/purse';

export interface BoardGroup {
  seriesId: string;
  seriesName: string;
  rows: TeamRow[];
}

/** Rows grouped by series, in board order (highest series first). */
export function boardGroups(rows: readonly TeamRow[]): BoardGroup[] {
  const out: BoardGroup[] = [];
  for (const r of rows) {
    let g = out.find((x) => x.seriesId === r.seriesId);
    if (!g) {
      g = { seriesId: r.seriesId, seriesName: r.seriesName, rows: [] };
      out.push(g);
    }
    g.rows.push(r);
  }
  return out;
}

export const rowKey = (r: TeamRow) => `${r.seriesId}/${r.teamId}`;

/** The short tag at the end of a row. */
export function rowTag(r: TeamRow): { text: string; kind: 'wants' | 'mine' | 'locked' } {
  if (r.state === 'wants') return { text: 'Wants you', kind: 'wants' };
  if (r.state === 'resign') return { text: 'Your team', kind: 'mine' };
  if (r.state === 'yours') return { text: 'Your team', kind: 'mine' };
  return { text: r.reason, kind: 'locked' };
}

/** The row picked when the board opens: your team. */
export function firstPick(rows: readonly TeamRow[]): TeamRow | undefined {
  return rows.find((r) => r.state === 'yours' || r.state === 'resign') ?? rows[0];
}

export function tierLine(r: TeamRow): string {
  return `${TIER_NAMES[r.tier]} · ${r.seriesName.replace(' Stock Car', '')}`;
}

/** What the deal is, or why there's none. */
export function dealLine(r: TeamRow): string {
  const yrs = (n: number) => `${n} season${n === 1 ? '' : 's'}`;
  if (r.state === 'wants')
    return `${yrs(r.seasons)}, ${money(r.bonus)} to sign. Their shop comes with the seat.`;
  if (r.state === 'resign')
    return `Your contract is up. They'll keep you for ${yrs(r.seasons)}, ${money(r.bonus)} to re-sign.`;
  if (r.state === 'yours') return `You're under contract: ${r.reason}.`;
  return `${r.reason}.`;
}

/** The sign button for the picked row (null when it can't be signed). */
export function signLabel(r: TeamRow): string | null {
  if (r.state === 'wants') return `Sign with ${shortName(r.teamName)}`;
  if (r.state === 'resign') return `Re-sign with ${shortName(r.teamName)}`;
  if (r.state === 'yours') return `Stay with ${shortName(r.teamName)}`;
  return null;
}

/** "Venturetti Motorsports" → "Venturetti" for buttons. */
export function shortName(name: string): string {
  const words = name.split(' ');
  const tail = new Set([
    'Racing',
    'Motorsports',
    'Speed',
    'Garage',
    'Group',
    'Team',
    'Motor',
    'Club',
  ]);
  while (words.length > 1 && tail.has(words[words.length - 1] ?? '')) words.pop();
  return words.join(' ');
}

/** The line on the season-complete screen and home's hero. */
export function offersLine(rows: readonly TeamRow[]): string {
  const n = rows.filter((r) => r.state === 'wants').length;
  const mine = rows.find((r) => r.state === 'yours');
  if (mine) {
    return n > 0
      ? `You're under contract with ${mine.teamName}, but ${n} ${n === 1 ? 'team wants' : 'teams want'} to buy you out.`
      : `You're under contract with ${mine.teamName} for next season.`;
  }
  return n > 0
    ? `Your contract is up. ${n} ${n === 1 ? 'team wants' : 'teams want'} you.`
    : 'Your contract is up. Your team wants you back.';
}
