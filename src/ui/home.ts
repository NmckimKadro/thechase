/**
 * The home screen's words and numbers: the screen the game opens on. One card
 * for what to do next (learn, start a career, race the next round, or wrap up
 * the season) and one list of everything else, each row showing its key
 * number. Pure, so it's tested without a page; `src/game/home-view.ts` draws it.
 */
import { careerBoard, seriesOf, type Career } from '../career/career';
import { offersLine } from './teams';
import { overall } from '../career/driver';
import { pointsPosition, seasonOver, seasonRank, standings } from '../career/season';
import { money } from '../data/purse';
import { lapsFor } from '../data/race-length';
import { PLAYER } from '../data/roster';
import type { Track } from '../sim/track';
import { goalText } from '../career/sponsor';
import { nextSetup, offSeason, type HubTab } from './hub';
import { scheduleTile } from './schedule';

const KIND_WORDS = {
  short: 'Short track',
  intermediate: 'Intermediate',
  superspeedway: 'Superspeedway',
} as const;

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
  | { kind: 'season-over'; title: string; line: string; offers: number; nextYear: number };

export type HomeTileId = HubTab | 'quick';

export interface HomeTile {
  id: HomeTileId;
  label: string;
  /** The tile's one number, big, in the display face; empty for the car tile (it shows the car). */
  value: string;
  /** Shows the player's car in its sponsor's paint instead of a number. */
  car?: boolean;
  sub: string;
  /** Draws the eye: something waits there (an open market). */
  hot: boolean;
}

export interface HomeView {
  /** Quick race is a button in the top bar (with a career; before one it's a tile). */
  quickButton: boolean;
  /** The series name, or null before a career. */
  series: string | null;
  /** "Round 4 of 11" */
  sub: string;
  hero: HomeHero;
  tiles: HomeTile[];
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

const QUICK: HomeTile = {
  id: 'quick',
  label: 'Quick race',
  value: 'Go',
  sub: 'Any track, any length',
  hot: false,
};
export function homeView(career: Career | null, tutorialDone: boolean): HomeView {
  if (!career) {
    return {
      quickButton: false,
      series: null,
      sub: 'Stock car racing',
      hero: tutorialDone ? { kind: 'start' } : { kind: 'learn' },
      tiles: [QUICK],
    };
  }
  const series = seriesOf(career);
  const done = career.season.results.length;
  const total = series.schedule.length;
  const over = seasonOver(series, career.season);
  const table = standings(career.season);
  const pts = pointsPosition(career.season, PLAYER.number);
  const me = table.find((s) => s.num === PLAYER.number);
  const leader = table[0];
  const t = career.totals;
  const open = offSeason(career);
  const gap =
    !me || !leader
      ? ''
      : leader.num === PLAYER.number
        ? `, leading by ${me.points - (table[1]?.points ?? 0)}`
        : `, ${leader.points - me.points} back`;
  const tiles: HomeTile[] = [
    {
      id: 'standings',
      label: 'Standings',
      value: done > 0 && pts > 0 ? ordinal(pts) : 'New',
      sub: done > 0 && me ? `${me.points} pts${gap}` : 'Everyone starts on zero',
      hot: false,
    },
    {
      id: 'garage',
      label: 'Garage',
      value: shortMoney(career.money),
      sub: `${overall(career.driver.ratings)} stars · shops`,
      hot: false,
    },
    {
      id: 'deals',
      label: 'Sponsor',
      value: '',
      // The tile shows the sponsor's name and logo itself; this line is the deal.
      sub: open ? 'Deals open' : `${money(career.sponsor.perRace)} a race`,
      hot: open,
      car: true,
    },
    {
      id: 'record',
      label: 'Record',
      value: String(t.wins),
      sub: `${t.wins === 1 ? 'win' : 'wins'} in ${t.starts} ${t.starts === 1 ? 'start' : 'starts'}`,
      hot: false,
    },
    {
      id: 'schedule',
      label: 'Schedule',
      ...scheduleTile(career),
      hot: false,
    },
  ];
  const head = {
    quickButton: true,
    series: series.name,
    sub: over
      ? `Season ${career.year} complete`
      : `Season ${career.year} · Round ${done + 1} of ${total}`,
    tiles,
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
      },
    };
  }
  const setup = nextSetup(career);
  if (!setup) return { ...head, hero: { kind: 'start' } };
  const tr = setup.track;
  return {
    ...head,
    hero: {
      kind: 'race',
      name: setup.round.name,
      track: tr,
      detail: `${KIND_WORDS[tr.kind]} · ${lapsFor(tr, career.length)} laps · start P${setup.gridSpot}`,
      goal: `${goalText(setup.goal)}: ${money(setup.goal.bonus)}`,
      note: open ? 'Sign a sponsor first.' : null,
    },
  };
}
