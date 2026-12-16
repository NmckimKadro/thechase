/**
 * The trophy room and the career record: worked out from the career's season
 * history and totals, so nothing extra is saved.
 */
import { seriesById } from '../data/ladder';
import { PLAYER } from '../data/roster';
import type { Career, SeasonSummary } from './career';
import { champion, seasonOver, seasonRank, standings } from './season';

/**
 * Every finished season: the history, plus this season once its last race is run (it only
 * goes into the history when you sign for next year, and a title should count at the flag:
 * Dec 16, the playtest critic saw Titles 0 right after winning one).
 */
export function finishedSeasons(career: Career): SeasonSummary[] {
  const series = seriesById(career.seriesId);
  if (!series || !seasonOver(series, career.season)) return career.history;
  const me = standings(career.season).find((x) => x.num === PLAYER.number);
  return [
    ...career.history,
    {
      year: career.year,
      seriesId: career.seriesId,
      position: seasonRank(series, career.season, PLAYER.number),
      points: me?.points ?? 0,
      wins: me?.wins ?? 0,
      champion: champion(series, career.season)?.num ?? '',
    },
  ];
}

export interface Trophy {
  id: string;
  title: string;
  detail: string;
  /** Championships stand out from milestones. */
  kind: 'title' | 'milestone';
}

const seriesName = (id: string) => seriesById(id)?.name ?? id;

/** Career milestones: [id, needed, title, detail]. */
const MILESTONES: readonly [keyof Career['totals'], number, string, string][] = [
  ['wins', 1, 'First win', 'Took a checkered flag.'],
  ['wins', 10, '10 wins', 'Ten career wins.'],
  ['wins', 25, '25 wins', 'Twenty-five career wins.'],
  ['wins', 50, '50 wins', 'Fifty career wins.'],
  ['starts', 100, '100 starts', 'A hundred races run.'],
  ['lapsLed', 100, '100 laps led', 'Out front for a hundred laps.'],
  ['lapsLed', 1000, '1,000 laps led', 'Out front for a thousand laps.'],
];

export function trophies(career: Career): Trophy[] {
  const out: Trophy[] = [];
  for (const h of finishedSeasons(career)) {
    if (h.champion === PLAYER.number) {
      out.push({
        id: `title-${h.year}`,
        title: `${seriesName(h.seriesId)} champion`,
        detail: `Season ${h.year}, ${h.wins} ${h.wins === 1 ? 'win' : 'wins'}, ${h.points} points.`,
        kind: 'title',
      });
    }
  }
  // The first season in each series above the start.
  const seen = new Set<string>();
  for (const h of [...career.history, { year: career.year, seriesId: career.seriesId }]) {
    if (seen.has(h.seriesId)) continue;
    seen.add(h.seriesId);
    if (seen.size === 1) continue;
    out.push({
      id: `reached-${h.seriesId}`,
      title: `Made the ${seriesName(h.seriesId)}`,
      detail: `Season ${h.year}.`,
      kind: 'milestone',
    });
  }
  for (const [key, needed, title, detail] of MILESTONES) {
    if (career.totals[key] >= needed) {
      out.push({ id: `${key}-${needed}`, title, detail, kind: 'milestone' });
    }
  }
  return out;
}

export interface RecordTile {
  label: string;
  value: string;
}

/** Career numbers for the record tab. */
export function recordTiles(career: Career): RecordTile[] {
  const t = career.totals;
  const titles = finishedSeasons(career).filter((h) => h.champion === PLAYER.number).length;
  return [
    { label: 'Seasons', value: String(career.history.length + 1) },
    { label: 'Starts', value: String(t.starts) },
    { label: 'Wins', value: String(t.wins) },
    { label: 'Top 5s', value: String(t.top5) },
    { label: 'Titles', value: String(titles) },
    { label: 'Laps led', value: t.lapsLed.toLocaleString('en-US') },
  ];
}

/** One line per finished season, latest first. */
export function seasonLines(career: Career): string[] {
  return [...finishedSeasons(career)].reverse().map((h) => {
    const ord = (n: number) =>
      `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
    const wins = h.wins === 1 ? '1 win' : `${h.wins} wins`;
    return `Season ${h.year}, ${seriesName(h.seriesId)}: ${ord(h.position)}, ${wins}, ${h.points} points.`;
  });
}
