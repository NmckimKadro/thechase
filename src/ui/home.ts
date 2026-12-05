/**
 * The home screen's words and numbers: the screen the game opens on. One card
 * for what to do next (learn, start a career, race the next round, or wrap up
 * the season) and one list of everything else, each row showing its key
 * number. Pure, so it's tested without a page; `src/game/home-view.ts` draws it.
 */
import { careerOffers, seriesOf, type Career } from '../career/career';
import { overall } from '../career/driver';
import { pointsPosition, seasonOver, seasonRank, standings } from '../career/season';
import { money } from '../data/purse';
import { lapsFor } from '../data/race-length';
import { carNumber, PLAYER } from '../data/roster';
import type { Track } from '../sim/track';
import { goalText } from '../career/sponsor';
import { nextSetup, offSeason, type HubTab } from './hub';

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

export type HomeTileId = HubTab | 'paint' | 'quick';

export interface HomeTile {
  id: HomeTileId;
  label: string;
  /** The tile's one number, big, in the display face; empty for the paint tile (it shows the car). */
  value: string;
  sub: string;
  /** Draws the eye: something waits there (an open market). */
  hot: boolean;
}

export interface HomeView {
  /** The series name, or null before a career. */
  series: string | null;
  /** "Round 4 of 11" */
  sub: string;
  hero: HomeHero;
  tiles: HomeTile[];
}

/** Money in a few characters for a tile: $82K, $1.2M. */
export function shortMoney(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1_000_000) return `${sign}$${trim(a / 1_000_000)}M`;
  if (a >= 1_000) return `${sign}$${Math.round(a / 1_000)}K`;
  return `${sign}$${Math.round(a)}`;
}
const trim = (x: number) => (x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace(/\.0$/, ''));

const QUICK: HomeTile = {
  id: 'quick',
  label: 'Quick race',
  value: 'Go',
  sub: 'Any track, any length',
  hot: false,
};
const paintTile = (): HomeTile => ({
  id: 'paint',
  label: 'Paint shop',
  value: '',
  sub: `Your #${carNumber(PLAYER.number)}`,
  hot: false,
});

export function homeView(career: Career | null, tutorialDone: boolean): HomeView {
  if (!career) {
    return {
      series: null,
      sub: 'Stock car racing',
      hero: tutorialDone ? { kind: 'start' } : { kind: 'learn' },
      tiles: [QUICK, paintTile()],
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
    paintTile(),
    {
      id: 'deals',
      label: 'Deals',
      value: open ? 'Open' : shortMoney(career.sponsor.perRace),
      sub: open ? 'Sign before round 1' : `a race, ${career.sponsor.sponsor.name}`,
      hot: open,
    },
    {
      id: 'record',
      label: 'Record',
      value: String(t.wins),
      sub: `${t.wins === 1 ? 'win' : 'wins'} in ${t.starts} ${t.starts === 1 ? 'start' : 'starts'}`,
      hot: false,
    },
    QUICK,
  ];
  const head = {
    series: series.name,
    sub: over
      ? `Season ${career.year} complete`
      : `Season ${career.year} · Round ${done + 1} of ${total}`,
    tiles,
  };
  if (over) {
    const rank = seasonRank(series, career.season, PLAYER.number);
    const offers = careerOffers(career).length;
    return {
      ...head,
      hero: {
        kind: 'season-over',
        title: rank === 1 ? 'Champion' : `${ordinal(rank)} in points`,
        line:
          offers > 0
            ? `${offers} ${offers === 1 ? 'team wants' : 'teams want'} you next season.`
            : `${me?.wins ?? 0} ${me?.wins === 1 ? 'win' : 'wins'} this season.`,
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
