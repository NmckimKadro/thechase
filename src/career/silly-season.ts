/**
 * The silly season (Nolan, 2026-12-16: "drivers sign with new teams", "and
 * drivers can retire or go down a series"). Between seasons the AI drivers
 * move: veterans retire, drivers who beat their car trade rides with ones on
 * better teams who didn't, drivers at the back of the points drop a series,
 * the best of each lower series move up into the seats that opened, and
 * rookies fill the regional tour.
 *
 * Car numbers belong to teams (Nolan, 2026-12-08), so a seat is a series and
 * a number and keeps its team and paint; only the person in it changes. The
 * career keeps who sits where (`career.roster`), and `rosterSeries` gives a
 * series with those people in its cars. A person's key is the seat they
 * started in (`series|number`), so their bio and track knack go with them.
 *
 * The moves are settled from the standings at the `SILLY.cut` weekend,
 * announced a few a week through the rest of the season and made when it
 * closes (`applySilly`, from `closeSeason`). Pure and seeded: no DOM.
 */
import { createRng, nextFloat, type DriverStyle } from '../sim';
import { LADDER } from '../data/ladder';
import { PLAYER, type Driver } from '../data/roster';
import { FIRST_NAMES, LAST_NAMES } from '../data/series';
import { seriesDrivers, teamOf, type Series } from '../data/tour';
import type { Career } from './career';
import { currentWeekend, simulateRace, WEEKENDS } from './schedule';
import { standings, type Season } from './season';

export const SILLY = {
  /** The weekend the moves are settled on: the standings after it decide them. */
  cut: 12,
  /** Most retirements in a series each year. */
  retire: 3,
  /** The age retirement comes up, the chance then and the chance added each year past it. */
  retireAge: 37,
  retireFrom: 0.12,
  retirePerYear: 0.08,
  /** Most ride swaps in a series each year. */
  swaps: 3,
  /** A driver beats (or trails) their car by this share of the field to earn (or lose) a ride. */
  swapGap: 0.25,
  /** Most drivers dropping out of a series each year, from behind this share of the points, by this chance. */
  down: 2,
  downFrom: 0.75,
  downChance: 0.5,
  /** Below these stars a driver loses the ride whatever the points say (index: the ladder). */
  floor: [1, 1.5, 2, 2.5] as const,
  /**
   * Drivers stay with their make (Nolan, Dec 16: drivers are loyal to their
   * manufacturer): a ride swap or a move down crosses makes only on this
   * chance, and moving up to a team of the same make is worth this much
   * score (about two stars): a pick from another make only when the make has nobody close.
   */
  makeSwitch: 0.15,
  makeBonus: 4,
  /** Rookies' stars (half steps) in the regional tour. */
  rookieStars: [1.5, 2.5] as const,
  /**
   * A year on, half a star by chance: up to `youngAge` drivers gain at
   * `youngGain`, up to `primeAge` at `primeGain`; from `oldAge` they lose at `oldLoss`.
   */
  youngAge: 25,
  youngGain: 0.5,
  primeAge: 30,
  primeGain: 0.2,
  oldAge: 36,
  oldLoss: 0.3,
  /** Moving up favors the young: score lost per year past this age. */
  upAge: 32,
  upAgeCost: 0.3,
};

/** A person in a seat. */
export interface Person {
  key: string;
  first: string;
  last: string;
  rating: number;
  style: DriverStyle;
  age: number;
  /** Seasons in this series, counting this one. */
  seasons: number;
}

/** Who sits in each car: series id, then car number. */
export type Seats = Record<string, Record<string, Person>>;

/**
 * retire: leaves racing. ride: a new team in the same series. up: moves up a
 * series. down: drops a series. out: lost the ride with no seat below. rookie:
 * a new driver in the regional tour.
 */
export type MoveKind = 'retire' | 'ride' | 'up' | 'down' | 'out' | 'rookie';

/** One move of the silly season. */
export interface Move {
  kind: MoveKind;
  /** The person, as they are when the move is settled. */
  who: Person;
  /** The seat they leave (not for a rookie). */
  from?: { series: string; num: string };
  /** The seat they take (not for a retirement or an out). */
  to?: { series: string; num: string };
  /** The weekend it's announced. */
  week: number;
}

/** The career's roster once a silly season has run. */
export interface RosterState {
  /** The season these seats are for. */
  year: number;
  seats: Seats;
  /** The moves that made them (this season's off-season news). */
  moves: Move[];
}

/** A seeded roll from 0 to 1 for a key and a salt (the same hash driver profiles use). */
export function keyRoll(key: string, salt: number): number {
  let h = 2166136261;
  for (const ch of `${key}|${salt}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** A driver's key: theirs once they've moved, else their series and number. */
export function personKey(series: Series, d: Driver): string {
  return d.key ?? `${series.id}|${d.number}`;
}

/** A driver's age before any silly season: older in higher series and among the best. */
export function baseAge(series: Series, d: Driver): number {
  const r = keyRoll(personKey(series, d), 1);
  return d.style === 'rookie'
    ? 18 + Math.floor(r * 5)
    : 21 + series.tier * 2 + Math.floor(d.rating * 2) + Math.floor(r * 9);
}

/** Seasons in the series before any silly season. */
export function baseSeasons(series: Series, d: Driver, age = baseAge(series, d)): number {
  if (d.style === 'rookie') return 1;
  return Math.max(1, Math.min(age - 19, 1 + Math.floor(keyRoll(personKey(series, d), 2) * 9)));
}

function personOf(series: Series, d: Driver): Person {
  const age = d.age ?? baseAge(series, d);
  return {
    key: personKey(series, d),
    first: d.first,
    last: d.last,
    rating: d.rating,
    style: d.style,
    age,
    seasons: d.seasons ?? baseSeasons(series, d, age),
  };
}

/** The data's own seats: every series' drivers where the game starts them. */
export function baseSeats(): Seats {
  const out: Seats = {};
  for (const s of LADDER) {
    const row: Record<string, Person> = {};
    for (const d of seriesDrivers(s)) row[d.number] = personOf(s, d);
    out[s.id] = row;
  }
  return out;
}

const viewCache = new WeakMap<RosterState, Map<string, Series>>();

/** A series with the career's people in its cars (the series itself before any silly season). */
export function rosterSeries(career: { roster?: RosterState }, series: Series): Series {
  return seatSeries(career.roster ?? null, series);
}

function seatSeries(roster: RosterState | null, series: Series): Series {
  const row = roster?.seats[series.id];
  if (!roster || !row) return series;
  let m = viewCache.get(roster);
  if (!m) viewCache.set(roster, (m = new Map()));
  const hit = m.get(series.id);
  if (hit) return hit;
  const drivers = series.drivers.map((d) => {
    const p = row[d.number];
    return p ? { ...d, ...p } : d;
  });
  const out: Series = { ...series, drivers };
  m.set(series.id, out);
  return out;
}

/** A series' season cut at the silly season's weekend. */
function seasonAtCut(career: Career, series: Series): Season {
  const at = (round: number) => series.schedule[round - 1]?.weekend ?? WEEKENDS + 1;
  if (series.id === career.seriesId) {
    return {
      ...career.season,
      results: career.season.results.filter((r) => at(r.round) <= SILLY.cut),
    };
  }
  return {
    seriesId: series.id,
    year: career.year,
    results: series.schedule
      .filter((r) => r.weekend <= SILLY.cut)
      .map((r) => simulateRace(series, r, career.seed, career.year)),
  };
}

interface Plan {
  moves: Move[];
  /** The seats after the moves, before the year on. */
  seats: Seats;
}

const planCache = new Map<string, Plan>();

/**
 * The coming silly season's moves, every series, in the order they're
 * announced; null before the cut weekend. The same career always gets the
 * same moves.
 */
export function sillySeason(career: Career): Move[] | null {
  if (currentWeekend(career) <= SILLY.cut) return null;
  return planFor(career).moves;
}

function planFor(career: Career): Plan {
  const id = `${career.seed}|${career.year}|${career.roster?.year ?? 0}|${career.seriesId}`;
  const hit = planCache.get(id);
  if (hit) return hit;
  const plan = planMoves(career);
  if (planCache.size > 8) planCache.clear();
  planCache.set(id, plan);
  return plan;
}

/** The moves announced by now, newest first. */
export function announced(career: Career): Move[] {
  const all = sillySeason(career);
  if (!all) return [];
  const now = currentWeekend(career);
  return all.filter((m) => m.week < now).reverse();
}

/** Empties a seat. */
function vacate(row: Record<string, Person> | undefined, num: string): void {
  if (row) Reflect.deleteProperty(row, num);
}

function move(kind: MoveKind, who: Person, from?: Move['from'], to?: Move['to']): Move {
  return { kind, who, ...(from ? { from } : {}), ...(to ? { to } : {}), week: 0 };
}

function planMoves(career: Career): Plan {
  const seats: Seats = structuredClone(career.roster?.seats ?? baseSeats());
  const year = career.year;
  const roll = (p: Person, salt: number) => keyRoll(`${p.key}|${year}`, salt);
  // Points places at the cut, by series: car number to place.
  const places: Record<string, Map<string, number>> = {};
  for (const s of LADDER) {
    const view = rosterSeries(career, s);
    const table = standings(seasonAtCut(career, view)).filter((r) => r.num !== PLAYER.number);
    places[s.id] = new Map(table.map((r, i) => [r.num, i + 1]));
  }
  const placeOf = (sid: string, num: string) =>
    places[sid]?.get(num) ?? Object.keys(seats[sid] ?? {}).length;
  const makeAt = (sid: string, num: string) => {
    const s = LADDER.find((x) => x.id === sid);
    return s ? teamOf(s, num)?.make : undefined;
  };
  // Seats, best team first.
  const seatOrder: Record<string, string[]> = {};
  for (const s of LADDER) seatOrder[s.id] = seriesDrivers(s).map((d) => d.number);

  // Retirements.
  const retires: Move[] = [];
  for (const s of LADDER) {
    const row = seats[s.id] ?? {};
    const n = Object.keys(row).length;
    const out = Object.entries(row)
      .map(([num, p]) => {
        let chance =
          p.age < SILLY.retireAge
            ? 0
            : SILLY.retireFrom + (p.age - SILLY.retireAge) * SILLY.retirePerYear;
        if (chance > 0 && placeOf(s.id, num) > n * 0.6) chance += 0.1;
        return { num, p, margin: chance - roll(p, 1) };
      })
      .filter((x) => x.margin > 0)
      .sort((a, b) => b.margin - a.margin)
      .slice(0, SILLY.retire);
    for (const { num, p } of out) {
      retires.push(move('retire', p, { series: s.id, num }));
      vacate(row, num);
    }
  }

  // Rides: a driver who beat their car trades with one on a better team who didn't.
  const rides: Move[] = [];
  const swapped = new Set<string>();
  for (const s of LADDER) {
    const row = seats[s.id] ?? {};
    const order = (seatOrder[s.id] ?? []).filter((num) => row[num]);
    const gap = Math.max(2, Math.round(order.length * SILLY.swapGap));
    const rank = (num: string) => order.indexOf(num) + 1;
    const hot = order
      .map((num) => ({ num, by: rank(num) - placeOf(s.id, num) }))
      .filter((x) => x.by >= gap)
      .sort((a, b) => b.by - a.by || a.num.localeCompare(b.num));
    let swaps = 0;
    for (const hh of hot) {
      if (swaps >= SILLY.swaps) break;
      if (swapped.has(`${s.id}|${hh.num}`)) continue;
      const cold = order
        .filter((num) => !swapped.has(`${s.id}|${num}`) && rank(num) < rank(hh.num))
        // Loyal to the make: a swap across makes only now and then.
        .filter(
          (num) =>
            makeAt(s.id, num) === makeAt(s.id, hh.num) ||
            roll(row[hh.num] as Person, 4) < SILLY.makeSwitch,
        )
        .map((num) => ({ num, by: placeOf(s.id, num) - rank(num) }))
        .filter((x) => x.by >= gap)
        .sort((a, b) => b.by - a.by || a.num.localeCompare(b.num))[0];
      if (!cold) continue;
      const a = row[hh.num] as Person;
      const b = row[cold.num] as Person;
      rides.push(move('ride', a, { series: s.id, num: hh.num }, { series: s.id, num: cold.num }));
      rides.push(move('ride', b, { series: s.id, num: cold.num }, { series: s.id, num: hh.num }));
      row[hh.num] = b;
      row[cold.num] = a;
      swapped.add(`${s.id}|${hh.num}`).add(`${s.id}|${cold.num}`);
      swaps++;
    }
  }

  // Down a series: drivers at the back of the points who aren't stars lose the ride.
  const fallen: Record<string, Person[]> = {};
  const fromMake = new Map<string, string | undefined>();
  const downs: Move[] = [];
  for (let i = 1; i < LADDER.length; i++) {
    const s = LADDER[i] as Series;
    const below = LADDER[i - 1] as Series;
    const row = seats[s.id] ?? {};
    const people = Object.entries(row);
    const n = people.length;
    const ratings = people.map(([, p]) => p.rating).sort((a, b) => a - b);
    const median = ratings[Math.floor(n / 2)] ?? 0;
    const out = people
      .filter(
        ([num, p]) =>
          !swapped.has(`${s.id}|${num}`) &&
          (p.rating < (SILLY.floor[i] ?? 0) ||
            (placeOf(s.id, num) > n * SILLY.downFrom &&
              p.rating <= median &&
              p.age >= SILLY.youngAge)),
      )
      .map(([num, p]) => ({
        num,
        p,
        margin: (p.rating < (SILLY.floor[i] ?? 0) ? 1 : SILLY.downChance) - roll(p, 3),
      }))
      .filter((x) => x.margin > 0)
      .sort((a, b) => b.margin - a.margin)
      .slice(0, SILLY.down);
    for (const { num, p } of out) {
      vacate(row, num);
      fromMake.set(p.key, makeAt(s.id, num));
      (fallen[below.id] ??= []).push(p);
      downs.push(move('down', p, { series: s.id, num }));
    }
  }

  // Top series first: drivers coming down take the weakest open seats, then
  // the best of the series below move up into the rest; rookies at the bottom.
  const ups: Move[] = [];
  const rookies: Move[] = [];
  for (let i = LADDER.length - 1; i >= 0; i--) {
    const s = LADDER[i] as Series;
    const row = (seats[s.id] ??= {});
    const open = (seatOrder[s.id] ?? []).filter((num) => !row[num]);
    for (const p of fallen[s.id] ?? []) {
      // The weakest open seat of their make, or (now and then, or when there's none) any.
      const loyal = roll(p, 5) >= SILLY.makeSwitch;
      const same = [...open].reverse().find((num) => makeAt(s.id, num) === fromMake.get(p.key));
      const seat = loyal && same ? same : open[open.length - 1];
      if (!seat) continue;
      open.splice(open.indexOf(seat), 1);
      row[seat] = { ...p, seasons: 0 };
      const d = downs.find((m) => m.who.key === p.key);
      if (d) d.to = { series: s.id, num: seat };
    }
    if (i === 0) {
      rookies.push(...rookiesFor(seats, s, open, career.seed, year));
      continue;
    }
    const below = LADDER[i - 1] as Series;
    const rowBelow = seats[below.id] ?? {};
    const picks = Object.entries(rowBelow)
      .filter(([num]) => !swapped.has(`${below.id}|${num}`))
      .map(([num, p]) => ({
        num,
        p,
        make: makeAt(below.id, num),
        score:
          p.rating * 2 -
          placeOf(below.id, num) / 4 -
          Math.max(0, p.age - SILLY.upAge) * SILLY.upAgeCost,
      }));
    // Best seat first, each to the best driver for it, their make counting.
    for (const seat of open) {
      const make = makeAt(s.id, seat);
      const worth = (c: (typeof picks)[number]) =>
        c.score + (c.make === make ? SILLY.makeBonus : 0);
      const pick = picks.reduce<(typeof picks)[number] | undefined>(
        (best, c) =>
          !best ||
          worth(c) > worth(best) ||
          (worth(c) === worth(best) && c.p.key.localeCompare(best.p.key) < 0)
            ? c
            : best,
        undefined,
      );
      if (!pick) break;
      picks.splice(picks.indexOf(pick), 1);
      row[seat] = { ...pick.p, seasons: 0 };
      vacate(rowBelow, pick.num);
      ups.push(
        move('up', pick.p, { series: below.id, num: pick.num }, { series: s.id, num: seat }),
      );
    }
  }
  // A driver coming down with no seat left is out of a ride.
  const landed = downs.filter((d) => d.to);
  const outs = downs.filter((d) => !d.to).map((d) => ({ ...d, kind: 'out' as const }));

  // Announced a few a week from the cut to the last weekend: the big news first.
  const all = [...interleave(retires, ups), ...landed, ...outs, ...rides, ...rookies];
  const weeks = WEEKENDS - SILLY.cut;
  const moves = all.map((m, i) => ({
    ...m,
    week: SILLY.cut + 1 + Math.min(weeks - 1, Math.floor((i * weeks) / Math.max(1, all.length))),
  }));
  return { moves, seats };
}

/** New drivers for the open regional seats, best seat first. */
function rookiesFor(
  seats: Seats,
  series: Series,
  open: readonly string[],
  seed: number,
  year: number,
): Move[] {
  const names = new Set<string>();
  for (const row of Object.values(seats))
    for (const p of Object.values(row)) names.add(`${p.first} ${p.last}`);
  const rng = createRng((seed ^ Math.imul(year + 1, 0x9e3779b1)) >>> 0);
  const pick = <T>(list: readonly T[]) => list[Math.floor(nextFloat(rng) * list.length)] as T;
  const [lo, hi] = SILLY.rookieStars;
  return open.map((seat, k) => {
    let first = pick(FIRST_NAMES);
    let last = pick(LAST_NAMES);
    while (names.has(`${first} ${last}`)) {
      first = pick(FIRST_NAMES);
      last = pick(LAST_NAMES);
    }
    names.add(`${first} ${last}`);
    const p: Person = {
      key: `rookie|${year + 1}|${k}`,
      first,
      last,
      rating: lo + Math.floor(nextFloat(rng) * ((hi - lo) * 2 + 1)) / 2,
      style: 'rookie',
      age: 17 + Math.floor(nextFloat(rng) * 4),
      seasons: 0,
    };
    (seats[series.id] ??= {})[seat] = p;
    return move('rookie', p, undefined, { series: series.id, num: seat });
  });
}

/** Retirements and the moves up they open, taking turns. */
function interleave(a: Move[], b: Move[]): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i] as Move);
    if (b[i]) out.push(b[i] as Move);
  }
  return out;
}

/**
 * The next season's roster from the career closing its season: the moves
 * made, then everyone a year older (the young a little better, the old a
 * little slower, a rookie's second season in a style of their own).
 */
export function applySilly(career: Career): RosterState {
  const plan = planFor(career);
  const seats: Seats = structuredClone(plan.seats);
  const year = career.year + 1;
  for (const row of Object.values(seats))
    for (const [num, p] of Object.entries(row)) row[num] = grow(p, year);
  return { year, seats, moves: plan.moves };
}

const LATER_STYLES: readonly DriverStyle[] = ['clean', 'aggressive', 'blocker'];

/** A year on. */
function grow(p: Person, year: number): Person {
  const r = keyRoll(`${p.key}|${year}`, 9);
  let rating = p.rating;
  if (p.age <= SILLY.youngAge && r < SILLY.youngGain) rating += 0.5;
  else if (p.age > SILLY.youngAge && p.age <= SILLY.primeAge && r < SILLY.primeGain) rating += 0.5;
  else if (p.age >= SILLY.oldAge && r < SILLY.oldLoss) rating -= 0.5;
  const style =
    p.style === 'rookie' && p.seasons >= 1
      ? (LATER_STYLES[Math.floor(keyRoll(p.key, 10) * LATER_STYLES.length)] as DriverStyle)
      : p.style;
  return {
    ...p,
    rating: Math.max(1, Math.min(5, rating)),
    style,
    age: p.age + 1,
    seasons: p.seasons + 1,
  };
}

/** Where each of these car numbers' drivers sits after the moves, when still in the series. */
export function followNumbers(
  before: Seats,
  after: Seats,
  seriesId: string,
  nums: readonly string[],
): Map<string, string> {
  const out = new Map<string, string>();
  const was = before[seriesId] ?? {};
  const now = Object.entries(after[seriesId] ?? {});
  for (const num of nums) {
    const key = was[num]?.key;
    const hit = key ? now.find(([, p]) => p.key === key) : undefined;
    if (hit) out.set(num, hit[0]);
  }
  return out;
}

/** The current seats: the career's, or the data's before any silly season. */
export function seatsOf(career: { roster?: RosterState }): Seats {
  return career.roster?.seats ?? baseSeats();
}
