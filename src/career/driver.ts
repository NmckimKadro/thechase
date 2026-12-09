/**
 * The player's driver ratings, 0 to 100 in six areas (Nolan, 2026-12-09). The
 * numbers set the stars: 52 is a star and a half, 70 three, 82 four, 94 and up
 * five (`starsOf`). Race results add points; the difficulty caps how high a
 * race can take you (`DRIVER.cap`), and above 90 every point comes slower, so
 * 97 is elite and 100 nearly out of reach. Ratings also slip after a bad
 * season and with age late in a career. Points are kept with a fraction; the
 * game shows whole numbers.
 */
import {
  NEUTRAL_CAR,
  type CarSetup,
  type Difficulty,
  type RaceState,
  type TrackKind,
} from '../sim';
import { playerCar, position } from '../sim';

export type RatingKey =
  'short' | 'intermediate' | 'superspeedway' | 'drafting' | 'racecraft' | 'restarts';

export const RATING_KEYS: readonly RatingKey[] = [
  'short',
  'intermediate',
  'superspeedway',
  'drafting',
  'racecraft',
  'restarts',
];

export type Ratings = Record<RatingKey, number>;

export interface DriverCareer {
  /** 0 to 100 in each area, with a fraction (shown as a whole number). */
  ratings: Ratings;
  age: number;
}

export const MIN_STARS = 0.5;
export const MAX_STARS = 5;
export const MAX_RATING = 100;
export const MIN_RATING = 1;

/** The rating that gives three stars, and the points per star either side. */
const THREE_STAR = 70;
const PER_STAR = 12;

export const DRIVER = {
  /** A new driver's age and rating in every area (a star and a half). */
  startAge: 19,
  startRating: 52,
  /** The rating that gives a neutral car (two and a half stars). */
  neutralRating: 64,
  /** Per star from neutral (12 points): corner speed (track-type rating). */
  grip: 0.003,
  /** Per star: draft bonus. */
  draft: 0.04,
  /** Per star: damage taken (racecraft), less per star up. */
  damage: 0.05,
  /** Per star: launch window at the start and restarts. */
  launch: 0.15,
  /** Points a full progress unit is worth (half a star). */
  unit: 6,
  /** Track-type progress for a finish: win, top 3, top 5, top 10, top half. */
  finish: [1, 0.7, 0.5, 0.3, 0.15],
  /** Drafting progress per minute in the draft, and the most per race. */
  draftPerMinute: 0.2,
  draftMax: 0.5,
  /** Racecraft: per pass, the most per race, per contact taken off, the floor. */
  perPass: 0.04,
  passMax: 0.4,
  perContact: 0.05,
  racecraftFloor: -0.2,
  /** Restarts: per spot gained on a restart, and the most per race. */
  perRestartGain: 0.15,
  restartMax: 0.5,
  /** The highest a race on each difficulty can take a rating. Easier races never pull you down. */
  cap: { rookie: 75, pro: 90, legend: 100 } as Record<Difficulty, number>,
  /** From this rating up, gains come at `slowStart` of the pace, shrinking to `slowest` at 100. */
  slowFrom: 90,
  slowStart: 0.6,
  slowest: 0.1,
  /** Average finish in the back share of the field counts as a bad season. */
  badSeason: 0.6,
  /** A bad season takes this much progress off each track-type rating. */
  badSeasonProgress: 0.6,
  /** From this age the highest rating drops half a star (6 points) each season, twice from `ageTwice`. */
  ageDecline: 35,
  ageTwice: 40,
} as const;

const all = (n: number): Ratings => ({
  short: n,
  intermediate: n,
  superspeedway: n,
  drafting: n,
  racecraft: n,
  restarts: n,
});

const clampRating = (n: number) => Math.min(MAX_RATING, Math.max(MIN_RATING, n));
const clampStars = (n: number) => Math.min(MAX_STARS, Math.max(MIN_STARS, n));

/** The rating for a star count: `ratingFor(3)` is 70. */
export function ratingFor(stars: number): number {
  return THREE_STAR + (stars - 3) * PER_STAR;
}

/** Stars for a rating, in half stars, rounded down: 52 is 1.5, 70 is 3, 94 and up is 5. */
export function starsOf(rating: number): number {
  return clampStars(Math.floor((3 + (shown(rating) - THREE_STAR) / PER_STAR) * 2 + 1e-9) / 2);
}

/** A rating as shown: a whole number. */
export function shown(rating: number): number {
  return Math.floor(rating);
}

/** A new driver; `stars` sets every rating (`ratingFor`). */
export function newDriver(stars?: number, age: number = DRIVER.startAge): DriverCareer {
  const r = stars === undefined ? DRIVER.startRating : ratingFor(stars);
  return { ratings: all(clampRating(r)), age };
}

/** The overall rating: the average of the six, as shown (a whole number). */
export function overallRating(r: Ratings): number {
  return shown(RATING_KEYS.reduce((a, k) => a + r[k], 0) / RATING_KEYS.length);
}

/** The overall star rating, from the overall number. */
export function overall(r: Ratings): number {
  return starsOf(overallRating(r));
}

/** The star rating for a kind of track (the grid reads it). */
export function trackRating(r: Ratings, kind: TrackKind): number {
  return starsOf(r[kind]);
}

/** Progress from this half star to the next, 0 to 1, for a rating's bar. */
export function starProgress(rating: number): number {
  if (rating >= ratingFor(MAX_STARS)) return 1;
  const step = PER_STAR / 2;
  const from = ratingFor(MIN_STARS);
  if (rating <= from) return 0;
  return ((rating - from) % step) / step;
}

/** What the driver's ratings do to the car at this kind of track. */
export function driverSetup(r: Ratings, kind: TrackKind): CarSetup {
  const d = (n: number) => (n - DRIVER.neutralRating) / PER_STAR;
  return {
    ...NEUTRAL_CAR,
    grip: 1 + DRIVER.grip * d(r[kind]),
    draft: 1 + DRIVER.draft * d(r.drafting),
    damage: 1 - DRIVER.damage * d(r.racecraft),
    launch: 1 + DRIVER.launch * d(r.restarts),
  };
}

/**
 * Add progress (1 is half a star, `DRIVER.unit` points) to a rating. A gain
 * stops at the difficulty's cap and comes slower above `slowFrom`; a loss
 * always counts.
 */
function addProgress(d: DriverCareer, key: RatingKey, amount: number, cap = MAX_RATING): void {
  const r = d.ratings[key];
  if (amount < 0) {
    d.ratings[key] = clampRating(r + amount * DRIVER.unit);
    return;
  }
  if (r >= cap) return;
  let left = amount * DRIVER.unit;
  let now = r;
  // Step a point at a time so the slowdown above 90 bites as the rating climbs.
  while (left > 0 && now < cap) {
    const slow =
      now < DRIVER.slowFrom
        ? 1
        : DRIVER.slowStart -
          ((DRIVER.slowStart - DRIVER.slowest) * (now - DRIVER.slowFrom)) /
            (MAX_RATING - DRIVER.slowFrom);
    const take = Math.min(left, 1);
    now += take * slow;
    left -= take;
  }
  d.ratings[key] = clampRating(Math.min(cap, now));
}

/** What a race did for each rating, as progress. */
export interface RaceGrowth {
  position: number;
  /** Progress per rating: 1 is half a star (`DRIVER.unit` points). */
  gains: Partial<Ratings>;
  /** The highest this race can take a rating (`DRIVER.cap` by difficulty). */
  cap?: number;
}

/** Progress earned in a finished race, from its finish and stats. */
export function raceGrowth(race: RaceState): RaceGrowth {
  const P = playerCar(race);
  const pos = race.player.out ? race.cars.length : position(race, P);
  const field = race.cars.length;
  const st = race.stats;
  const f = DRIVER.finish;
  const finish =
    pos === 1
      ? f[0]
      : pos <= 3
        ? f[1]
        : pos <= 5
          ? f[2]
          : pos <= 10
            ? f[3]
            : pos <= field / 2
              ? f[4]
              : 0;
  const gains: Partial<Ratings> = {
    [race.track.kind]: finish,
    drafting: Math.min(DRIVER.draftMax, (st.draftSeconds / 60) * DRIVER.draftPerMinute),
    racecraft: Math.max(
      DRIVER.racecraftFloor,
      Math.min(DRIVER.passMax, st.passes * DRIVER.perPass) - st.contacts * DRIVER.perContact,
    ),
    restarts: Math.min(DRIVER.restartMax, st.restartGains * DRIVER.perRestartGain),
  };
  return { position: pos, gains, cap: DRIVER.cap[race.config.difficulty] };
}

/** Apply a race's growth. Returns a new driver; the old one is unchanged. */
export function applyGrowth(driver: DriverCareer, growth: RaceGrowth): DriverCareer {
  const d = copy(driver);
  for (const key of RATING_KEYS) {
    const g = growth.gains[key];
    if (g) addProgress(d, key, g, growth.cap);
  }
  return d;
}

/**
 * The end of a season: a year older, a bad season (average finish in the back
 * of the field) costs track-type progress, and late in a career the best
 * ratings slip.
 */
export function endSeason(
  driver: DriverCareer,
  avgFinish: number,
  fieldSize: number,
): DriverCareer {
  const d = copy(driver);
  d.age++;
  const share = fieldSize > 1 ? (avgFinish - 1) / (fieldSize - 1) : 0;
  if (share > DRIVER.badSeason) {
    for (const k of ['short', 'intermediate', 'superspeedway'] as const) {
      addProgress(d, k, -DRIVER.badSeasonProgress);
    }
  }
  const drops = d.age >= DRIVER.ageTwice ? 2 : d.age >= DRIVER.ageDecline ? 1 : 0;
  for (let i = 0; i < drops; i++) {
    const best = RATING_KEYS.reduce((a, k) => (d.ratings[k] > d.ratings[a] ? k : a));
    d.ratings[best] = clampRating(d.ratings[best] - DRIVER.unit);
  }
  return d;
}

function copy(d: DriverCareer): DriverCareer {
  return { ratings: { ...d.ratings }, age: d.age };
}
