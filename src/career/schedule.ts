/**
 * The shared calendar: every series races on the top series' weekends, and the
 * lower series skip some, like the real ladder. The player's series has real
 * results (the races they drove); the other three are simulated here from the
 * drivers' stars, their teams' shops and a seeded roll, so the whole calendar
 * can be shown without running 60 more races. Pure and seeded: the same career
 * always shows the same results.
 */
import { createRng, nextFloat, type Rng, type TrackKind } from '../sim';
import { LADDER } from '../data/ladder';
import {
  raceTrack,
  seriesDrivers,
  teamOf,
  teamRating,
  type SeasonRace,
  type Series,
} from '../data/tour';
import { seriesOf, type Career } from './career';
import { personKey, rosterSeries } from './silly-season';
import { newSeason, seasonOver, type RoundResult, type Season } from './season';

/** Weekends in a season: the top series races every one of them. */
export const WEEKENDS = Math.max(...LADDER.map((s) => s.schedule.length));

/** How much each part counts in a simulated finish (stars are worth 1 each). */
export const SIM_RACE = {
  /** Per facility level away from the middle (5). */
  team: 0.12,
  /** A driver's knack for a kind of track, up to this much either way. */
  knack: 0.35,
  /** The spread of the day's roll (about one standard deviation). */
  luck: 0.85,
  /** Chance a car has trouble (a wreck, a part) and drops to the back half. */
  trouble: 0.05,
};

/**
 * The weekend the career has reached: the weekend of the player's next race,
 * or one past the last once their season is over. Races on earlier weekends
 * have run; the rest haven't.
 */
export function currentWeekend(career: Career): number {
  const series = seriesOf(career);
  if (seasonOver(series, career.season)) return WEEKENDS + 1;
  return series.schedule[career.season.results.length]?.weekend ?? WEEKENDS + 1;
}

/** The round a series runs on a weekend, or null when it's off that weekend. */
export function raceOn(series: Series, weekend: number): SeasonRace | null {
  return series.schedule.find((r) => r.weekend === weekend) ?? null;
}

const hash = (...xs: number[]) => {
  let h = 0x811c9dc5;
  for (const x of xs) h = Math.imul(h ^ (x >>> 0), 0x01000193) >>> 0;
  return h;
};

/** Roughly normal: the mean of three uniforms, scaled to a standard deviation of 1. */
function roll(rng: Rng): number {
  return (nextFloat(rng) + nextFloat(rng) + nextFloat(rng) - 1.5) * 2;
}

const KINDS: readonly TrackKind[] = ['short', 'intermediate', 'superspeedway'];

/** The car numbers that start a simulated race: the series' drivers, by team. */
export function simField(series: Series): string[] {
  return seriesDrivers(series)
    .slice(0, series.fieldSize)
    .map((d) => d.number);
}

/**
 * A driver's knack for a kind of track (stars, either way), the same all
 * career: it goes with the person when the silly season moves them.
 */
export function knackFor(careerSeed: number, series: Series, num: string, kind: TrackKind): number {
  const d = series.drivers.find((x) => x.number === num);
  const key = d ? personKey(series, d) : `${series.id}|${num}`;
  const [from = '', seat = ''] = key.split('|');
  const at = LADDER.findIndex((s) => s.id === from);
  // A driver from the data: their first series and number, as before the silly season.
  const k = createRng(
    at >= 0
      ? hash(careerSeed, at + 1, Number(seat) || 0, KINDS.indexOf(kind))
      : hash(careerSeed, textHash(key), KINDS.indexOf(kind)),
  );
  return (nextFloat(k) * 2 - 1) * SIM_RACE.knack;
}

function textHash(text: string): number {
  let h = 0x811c9dc5;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

/** One simulated race: the finishing order and who led a lap. */
export function simulateRace(
  series: Series,
  race: SeasonRace,
  careerSeed: number,
  year: number,
): RoundResult {
  const sid = LADDER.findIndex((s) => s.id === series.id) + 1;
  const rng = createRng(hash(careerSeed, year, sid, race.round));
  const kind = raceTrack(race).kind;
  const scored = seriesDrivers(series)
    .slice(0, series.fieldSize)
    .map((d) => {
      const knack = knackFor(careerSeed, series, d.number, kind);
      const team = teamOf(series, d.number);
      const shop = ((team ? teamRating(team) : 5) - 5) * SIM_RACE.team;
      let score = d.rating + shop + knack + roll(rng) * SIM_RACE.luck;
      if (nextFloat(rng) < SIM_RACE.trouble) score -= 4;
      return { num: d.number, score };
    })
    .sort((a, b) => b.score - a.score);
  const order = scored.map((s) => s.num);
  // The winner led; a few others near the front led a lap or two.
  const led = new Set(order.slice(0, 1));
  const extra = Math.floor(nextFloat(rng) * 4);
  for (let i = 0; i < extra; i++) {
    const pick = order[1 + Math.floor(nextFloat(rng) * Math.min(9, order.length - 1))];
    if (pick) led.add(pick);
  }
  return { round: race.round, order, led: [...led] };
}

/**
 * A series' season so far, as the career sees it: the player's own season for
 * their series, a simulated one for the others (every round on a weekend the
 * career has passed).
 */
export function seasonFor(career: Career, base: Series): Season {
  if (base.id === career.seriesId) return career.season;
  const series = rosterSeries(career, base);
  const now = currentWeekend(career);
  const season = newSeason(series, career.year);
  season.results = series.schedule
    .filter((r) => r.weekend < now)
    .map((r) => simulateRace(series, r, career.seed, career.year));
  return season;
}
