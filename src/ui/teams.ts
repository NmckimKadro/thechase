/**
 * The team board's words, kept pure for tests: groups by series, the tag on
 * each row, the contract line and the sign button. `hub-view.ts` draws it.
 */
import { LET_GO, TIER_NAMES, type TeamRow } from '../career/contracts';
import { standings, type Season } from '../career/season';
import { MAKES } from '../data/makes';
import { money } from '../data/purse';
import { shopAverage, type Series } from '../data/tour';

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

/** The row picked when the board opens: your team, or the first team that wants you. */
export function firstPick(rows: readonly TeamRow[]): TeamRow | undefined {
  return (
    rows.find((r) => r.state === 'yours' || r.state === 'resign') ??
    rows.find((r) => r.state === 'wants') ??
    rows[0]
  );
}

export function tierLine(r: TeamRow): string {
  return `${TIER_NAMES[r.tier]} · ${r.seriesName.replace(' Stock Car', '')}`;
}

/** What the deal is, or why there's none. */
/** A deal's pay: a salary each season, or just the seat at the bottom of the ladder. */
export function payLine(salary: number, bonus: number): string {
  if (salary <= 0 && bonus <= 0)
    return 'a seat in the car and no pay. Teams here don’t pay drivers.';
  const sal = `${money(salary)} a season`;
  return bonus > 0 ? `${sal}, plus a ${money(bonus)} signing bonus.` : `${sal}.`;
}

/** "Average Joe Racing's development team", or null for a team that runs on its own. */
export function campLine(r: Pick<TeamRow, 'parentName'>): string | null {
  return r.parentName ? `${shortName(r.parentName)}’s development team` : null;
}

/** How the team stands to your make, in one sentence (empty for your own team). */
export function tieNote(r: TeamRow): string {
  const make = MAKES[r.make].name;
  if (r.tie === 'org') return `Same camp as your team: easier to sign, and a seat is always open.`;
  if (r.tie === 'make') return `They run ${make}, your make.`;
  if (r.tie === 'switch') return `Switching to ${make} takes more stars to sign and pays half.`;
  if (r.tie === 'none')
    return `Sign here and you’re a ${make} driver. ${make} teams look after their own; switching makes later takes more stars and pays half.`;
  return '';
}

export function dealLine(r: TeamRow): string {
  const yrs = (n: number) => `${n} season${n === 1 ? '' : 's'}`;
  if (r.state === 'wants') return `${yrs(r.seasons)}, ${payLine(r.salary, r.bonus)} ${tieNote(r)}`;
  if (r.state === 'resign')
    return `Your contract is up. They'll keep you for ${yrs(r.seasons)}, ${payLine(r.salary, r.bonus)}`;
  if (r.state === 'yours') return `You're under contract: ${r.reason}.`;
  if (r.reason === LET_GO)
    return 'You missed the owner’s goal two seasons running, so they let you go. Sign with a team that wants you.';
  return `${r.reason}. ${tieNote(r)}`.trim();
}

/** The sign button for the picked row (null when it can't be signed). */
export function signLabel(r: TeamRow): string | null {
  if (r.state === 'wants') return `Sign with ${shortName(r.teamName)}`;
  if (r.state === 'resign') return `Re-sign with ${shortName(r.teamName)}`;
  if (r.state === 'yours') return `Stay with ${shortName(r.teamName)}`;
  return null;
}

/** The Sign button's word in the bottom row; the team's name is right above it. */
export function signWord(r: TeamRow): string {
  if (r.state === 'wants') return 'Sign';
  if (r.state === 'resign') return 'Re-sign';
  return 'Stay';
}

/** Teams on one page of the team board. */
export const TEAMS_PER_PAGE = 5;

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
  if (rows.some((r) => r.reason === LET_GO)) {
    return `Your team let you go. ${n} ${n === 1 ? 'team wants' : 'teams want'} you.`;
  }
  if (mine) {
    return n > 0
      ? `You're under contract with ${mine.teamName}, but ${n} ${n === 1 ? 'team wants' : 'teams want'} to buy you out.`
      : `You're under contract with ${mine.teamName} for next season.`;
  }
  return n > 0
    ? `Your contract is up. ${n} ${n === 1 ? 'team wants' : 'teams want'} you.`
    : 'Your contract is up. Your team wants you back.';
}

/** What a team did last season: its best points finish and its wins. */
export interface TeamRecord {
  /** The best points finish among its drivers, or null if none ran. */
  best: number | null;
  wins: number;
}

export function teamRecord(season: Season, lineup: readonly string[]): TeamRecord {
  const table = standings(season);
  let best: number | null = null;
  let wins = 0;
  table.forEach((s, i) => {
    if (!lineup.includes(s.num)) return;
    if (best === null) best = i + 1;
    wins += s.wins;
  });
  return { best, wins };
}

/** A team's shop as one number: the average level, to one decimal. */
export function shopLevel(row: TeamRow): number {
  return Math.round(shopAverage(row.facilities) * 10) / 10;
}

/** A team's drivers for the board: number, short name, stars. */
export function lineupRows(
  series: Series,
  lineup: readonly string[],
): { num: string; name: string; stars: number }[] {
  return lineup.flatMap((num) => {
    const d = series.drivers.find((x) => x.number === num);
    return d ? [{ num, name: `${d.first[0] ?? ''}. ${d.last}`, stars: d.rating }] : [];
  });
}

/** "1st", "2nd", "11th". */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}
