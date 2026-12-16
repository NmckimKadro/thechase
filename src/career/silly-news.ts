/**
 * The silly season's words: a headline and a line for each move, for the
 * Drivers page, the season-complete screen and driver profiles. Pure: no DOM.
 */
import type { Career } from './career';
import { announced, type Move } from './silly-season';
import { seriesById } from '../data/ladder';
import { teamOf } from '../data/tour';

export interface MoveNews {
  title: string;
  text: string;
}

const seriesName = (id: string) => {
  const s = seriesById(id);
  return s ? (s.id === 'regional' ? 'the Regional Tour' : `the ${s.name}`) : id;
};

/** "the #24 at Hen House Motorsports" or "the #24". */
function seat(at: { series: string; num: string }): string {
  const s = seriesById(at.series);
  const t = s ? teamOf(s, at.num) : undefined;
  return t ? `the #${at.num} at ${t.name}` : `the #${at.num}`;
}

function teamName(at: { series: string; num: string }): string {
  const s = seriesById(at.series);
  return (s && teamOf(s, at.num)?.name) ?? `the #${at.num}`;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const seasonsWord = (n: number) => (n === 1 ? '1 season' : `${n} seasons`);

/**
 * A move as news. `done`: the move has been made (this season's off-season
 * news); otherwise it's announced for next season.
 */
export function moveNews(m: Move, done = false): MoveNews {
  const who = `${m.who.first} ${m.who.last}`;
  const will = (now: string, then: string) => (done ? then : now);
  switch (m.kind) {
    case 'retire':
      return {
        title: will(`${who} to retire`, `${who} retired`),
        text: m.from
          ? `${will('Steps away', 'Stepped away')} at ${m.who.age} after ${seasonsWord(m.who.seasons)} in ${seriesName(m.from.series)}. ${capital(seat(m.from))} ${will('needs', 'needed')} a driver.`
          : `${will('Steps away', 'Stepped away')} at ${m.who.age}.`,
      };
    case 'ride':
      if (!m.to) return { title: who, text: '' };
      return {
        title: will(`${who} to ${teamName(m.to)}`, `${who} joined ${teamName(m.to)}`),
        text: `${will('Leaves', 'Left')} ${m.from ? teamName(m.from) : 'their team'} for ${seat(m.to)}.`,
      };
    case 'up':
      return {
        title: will(`${who} moves up`, `${who} moved up`),
        text: `${will('Takes', 'Took')} ${m.to ? seat(m.to) : 'a seat'} in ${m.to ? seriesName(m.to.series) : 'the series above'}.`,
      };
    case 'down':
      return {
        title: will(`${who} drops a series`, `${who} dropped a series`),
        text: `${will('Loses', 'Lost')} ${m.from ? seat(m.from) : 'the ride'} and drives ${m.to ? seat(m.to) : 'a seat'} in ${m.to ? seriesName(m.to.series) : 'the series below'}.`,
      };
    case 'out':
      return {
        title: will(`${who} loses the ride`, `${who} lost the ride`),
        text: `${m.from ? seat(m.from) : 'The car'} ${will('goes', 'went')} to someone else, with no seat for them below.`,
      };
    case 'rookie':
      return {
        title: `Rookie: ${who}`,
        text: `${m.who.age} years old, ${will('gets', 'got')} ${m.to ? seat(m.to) : 'a seat'} in ${m.to ? seriesName(m.to.series) : 'the Regional Tour'}.`,
      };
  }
}

/** The move touches this series: someone leaves it or arrives in it. */
export function touches(m: Move, seriesId: string): boolean {
  return m.from?.series === seriesId || m.to?.series === seriesId;
}

/** The car number in the series this move's driver runs now (before the move), if any. */
export function numberNow(m: Move, seriesId: string): string | null {
  return m.from?.series === seriesId ? m.from.num : null;
}

/** What's been announced for a driver now in this series' car, as a line for their profile, or ''. */
export function nextSeasonLine(career: Career, seriesId: string, num: string): string {
  const m = announced(career).find((x) => x.from?.series === seriesId && x.from.num === num);
  if (!m) return '';
  switch (m.kind) {
    case 'retire':
      return 'Retiring at the end of the season.';
    case 'out':
      return 'Out of a ride after this season.';
    case 'ride':
    case 'up':
    case 'down':
      return m.to
        ? `Next season: ${seat(m.to)}${m.to.series === seriesId ? '' : ` in ${seriesName(m.to.series)}`}.`
        : '';
    default:
      return '';
  }
}

/** How a move sorts on a list: the moves that shake the series most first. */
export const KIND_ORDER: Record<Move['kind'], number> = {
  retire: 0,
  up: 1,
  down: 2,
  ride: 3,
  out: 4,
  rookie: 5,
};
