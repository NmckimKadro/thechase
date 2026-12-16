/**
 * The home screen's words and numbers: the screen the game opens on. One card
 * for what to do next (learn, start a career, race the next round, or wrap up
 * the season) and one list of everything else, each row showing its key
 * number. Pure, so it's tested without a page; `src/game/home-view.ts` draws it.
 */
import { kindShort, kindWords } from './quick';
import {
  careerBoard,
  careerVerdict,
  playerTeam,
  seriesOf,
  type Career,
  type TeamTag,
} from '../career/career';
import { offersLine } from './teams';
import { overall } from '../career/driver';
import { seasonOver, seasonRank } from '../career/season';
import { money } from '../data/purse';
import { lapsFor } from '../data/race-length';
import { PLAYER } from '../data/roster';
import type { Track } from '../sim/track';
import { goalText } from '../career/sponsor';
import { FANS, STREAK } from '../career/fans';
import { seriesTrack } from '../data/ladder';
import { TRACK_TOWNS } from '../data/tracks';
import { nextSetup, offSeason, standingsRows, type HubTab } from './hub';

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
};

/** What the big card on the left says, and what its button does. */
export type HomeHero =
  | { kind: 'learn' }
  | { kind: 'start' }
  | {
      kind: 'race';
      name: string;
      track: Track;
      /** "Short · 66 laps · start 9th" */
      detail: string;
      goal: string;
      /** Off-season: deals and the crew chief are open. */
      note: string | null;
    }
  | {
      kind: 'season-over';
      title: string;
      line: string;
      offers: number;
      nextYear: number;
      /** The owner's verdict: "Owner goal top 20: met". */
      owner: string;
    };

export type HomeTileId = HubTab;

/** One stop on the schedule strip: the last race, the next one and the one after. */
export interface StripNode {
  /** "Round 4" */
  label: string;
  name: string;
  state: 'done' | 'next' | 'later';
  /** Under a run race: "Won", "P7". Under the next race: where you start. */
  result: string | null;
  /** The last race's headline: your quote from the interview, or a rival's comeback to it. */
  news?: { by: string; quote: string };
}

export interface StandingLine {
  pos: number | null;
  name: string;
  points: number;
  /** Star rating: the pylon shows it before the first race, when every car has 0 points. */
  stars: number;
  me: boolean;
  team: TeamTag | null;
}

/** The box under the strip: the top of the table, then the cars around you. */
export interface HomeTable {
  title: string;
  /** What the right column shows: points, or stars before the first race (the favorites). */
  col: 'points' | 'stars';
  rows: StandingLine[];
}

export interface HomeButton {
  id: HomeTileId;
  label: string;
}

export interface HomeView {
  /** The series name, or null before a career. */
  series: string | null;
  /** "Round 4 of 11" */
  sub: string;
  /** Chase Cash in the top bar, or null before a career. */
  money: string | null;
  /** "Year 1" in the top bar. */
  year: string | null;
  /** Your team, in the top bar; null before a career. */
  team: TeamTag | null;
  /** No sponsor signed: the main button opens the sponsor pick before the next race. */
  needSponsor: boolean;
  hero: HomeHero;
  strip: StripNode[];
  table: HomeTable | null;
  /**
   * Fan support, 0 to 100, the head count beside it ("1.1K fans"), and a hot
   * streak or wreck run when one is on ("Hot streak 4", "Wreck run 2").
   */
  fans: { pct: number; count: string; streak: { text: string; hot: boolean } | null } | null;
  /** The driver's face, for the driver box. */
  face: number | null;
  /** The driver's overall stars. */
  stars: number | null;
  /**
   * The sponsor box's line: this race's goal and bonus ("Make 8 passes +3 CC"),
   * or a nudge when the market is open.
   */
  deal: { line: string; open: boolean } | null;
  buttons: HomeButton[];
}

/** Chase Cash in a few characters for a tile: 82 CC, 1.2K CC. */
export function shortMoney(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1_000_000) return `${sign}${trim(a / 1_000_000)}M CC`;
  if (a >= 1_000) return `${sign}${trim(a / 1_000)}K CC`;
  return `${sign}${Math.round(a)} CC`;
}
const trim = (x: number) => (x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace(/\.0$/, ''));

/** A head count in a few characters: 640, 2.4K, 1.1M. */
export function shortCount(n: number): string {
  return shortMoney(n).replace(' CC', '');
}

/**
 * Fan support as a percent, like Retro Bowl's fan bar. On a log scale, so the
 * first few hundred fans move it as much as the last fifty thousand: 100 fans
 * is empty, `FANS.appealFans` (full marks with sponsors) is full.
 */
/** A hot streak or wreck run worth showing, or null. */
export function streakLabel(streak: number): { text: string; hot: boolean } | null {
  if (streak >= STREAK.hotFrom) return { text: `Hot streak ${streak}`, hot: true };
  if (-streak >= STREAK.coldFrom) return { text: `Wreck run ${-streak}`, hot: false };
  return null;
}

/** The results' words for a streak's fans: "hot streak of 4, +60", or null. */
export function streakNote(streak: number, fans: number): string | null {
  const n = Math.abs(fans).toLocaleString('en-US');
  if (streak >= STREAK.hotFrom) return `hot streak of ${streak}, +${n}`;
  if (-streak >= STREAK.coldFrom) return `${-streak} wrecks in a row, −${n}`;
  return null;
}

export function fanPercent(fans: number): number {
  const x = Math.log10(Math.max(1, fans) / 100) / Math.log10(FANS.appealFans / 100);
  return Math.round(100 * Math.min(1, Math.max(0, x)));
}

/** The table box: up to five rows, the leader first and you always in it. */
export function tableRows<T extends { me: boolean }>(rows: T[], size = 5): T[] {
  const i = rows.findIndex((r) => r.me);
  if (i < size) return rows.slice(0, size);
  const end = Math.min(rows.length, i + 2);
  const first = rows[0];
  return first ? [first, ...rows.slice(end - (size - 1), end)] : rows.slice(0, size);
}

// Quick race lives on the start screen, not here (Nolan, 2026-12-08).
const FRESH_BUTTONS: HomeButton[] = [];
const CAREER_BUTTONS: HomeButton[] = [
  { id: 'garage', label: 'Garage' },
  { id: 'office', label: 'Office' },
  { id: 'record', label: 'Record' },
];

/** A headline as the strip shows it: who said it, and the words. */
export function newsLine(news: NonNullable<Career['news']>): { by: string; quote: string } {
  if (news.rival) return { by: `#${news.rival.num} fires back`, quote: `“${news.rival.text}”` };
  return { by: news.pre ? 'You said before' : 'You said', quote: `“${news.quote}”` };
}

export function homeView(career: Career | null, tutorialDone: boolean): HomeView {
  if (!career) {
    return {
      series: null,
      sub: 'Stock car racing',
      money: null,
      year: null,
      team: null,
      needSponsor: false,
      hero: tutorialDone ? { kind: 'start' } : { kind: 'learn' },
      strip: [],
      table: null,
      fans: null,
      face: null,
      stars: null,
      deal: null,
      buttons: FRESH_BUTTONS,
    };
  }
  const series = seriesOf(career);
  const done = career.season.results.length;
  const total = series.schedule.length;
  const over = seasonOver(series, career.season);
  const open = offSeason(career);
  const setup = over ? null : nextSetup(career);

  // The strip: the last race run, the next, the one after (three stops).
  const first = Math.max(0, Math.min(done - 1, total - 3));
  const strip: StripNode[] = series.schedule.slice(first, first + 3).map((race, k) => {
    const i = first + k;
    const res = career.season.results[i];
    const at = res ? res.order.indexOf(PLAYER.number) + 1 : 0;
    const state = res ? 'done' : i === done ? 'next' : 'later';
    return {
      label: `Round ${i + 1}`,
      name: race.name,
      state,
      result: res
        ? at === 1
          ? 'Won'
          : at > 0
            ? `P${at}`
            : null
        : state === 'next' && setup
          ? `${TRACK_TOWNS[race.trackId] ?? kindShort(setup.track)} · start P${setup.gridSpot}`
          : (TRACK_TOWNS[race.trackId] ?? kindShort(seriesTrack(series, race))),
    };
  });
  // The interview's headline sits on the last race run, until the next race.
  const news = career.news;
  const last = strip.filter((n) => n.state === 'done').pop();
  if (news && last) last.news = newsLine(news);

  const rows = standingsRows(career).map((r) => ({
    pos: done > 0 ? r.pos : null,
    name: r.name,
    points: r.points,
    stars: r.stars,
    me: r.me,
    team: r.team,
  }));
  // Before the first race every car has 0 points: show the favorites by stars instead.
  const preseason = done === 0;
  if (preseason) rows.sort((a, b) => b.stars - a.stars || Number(b.me) - Number(a.me));
  const head = {
    series: series.name,
    sub: over
      ? `Season ${career.year} complete`
      : `Season ${career.year} · Round ${done + 1} of ${total}`,
    money: money(career.money),
    year: `Year ${career.year}`,
    team: playerTeam(career),
    needSponsor: !career.sponsor && !over,
    strip,
    table: {
      title: series.name.replace(/ Series$/, ''),
      col: preseason ? ('stars' as const) : ('points' as const),
      rows: tableRows(rows),
    },
    fans: {
      pct: fanPercent(career.fans.fans),
      count: `${shortCount(career.fans.fans)} fans`,
      streak: streakLabel(career.fans.streak ?? 0),
    },
    face: career.face,
    stars: overall(career.driver.ratings),
    deal: {
      line: !career.sponsor
        ? 'Sign a sponsor'
        : setup
          ? `${goalText(setup.goal)} +${money(setup.goal.bonus)}`
          : `Regular goal pays ${money(career.sponsor.bonus)}`,
      open: open || !career.sponsor,
    },
    buttons: CAREER_BUTTONS,
  };
  if (over) {
    const rank = seasonRank(series, career.season, PLAYER.number);
    const board = careerBoard(career);
    const offers = board.filter((r) => r.state === 'wants').length;
    return {
      ...head,
      hero: {
        kind: 'season-over',
        title: rank === 1 ? 'Champion' : `${ordinal(rank)} in points`,
        line: offersLine(board),
        offers,
        nextYear: career.year + 1,
        owner: ownerTag(career),
      },
    };
  }
  if (!setup) return { ...head, hero: { kind: 'start' } };
  const tr = setup.track;
  return {
    ...head,
    hero: {
      kind: 'race',
      name: setup.round.name,
      track: tr,
      detail: `${kindWords(tr)} · ${lapsFor(tr, career.length)} laps · start P${setup.gridSpot}`,
      goal: `${goalText(setup.goal)}: ${money(setup.goal.bonus)}`,
      note: !career.sponsor
        ? 'Sign a sponsor first.'
        : open
          ? 'Deals are open before the first race.'
          : null,
    },
  };
}

/** The season's verdict from the team owner, short: "Owner goal top 20: met". */
export function ownerTag(career: Career): string {
  const v = careerVerdict(career);
  const how = v.met ? 'met' : v.letGo ? 'missed again' : 'missed';
  return `Owner goal top ${v.goal}: ${how}`;
}
