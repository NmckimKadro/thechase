/**
 * The player's driver ratings, Retro Bowl style: half a star to 5 stars in
 * half-star steps. Each rating fills a progress bar from race results; a full
 * bar is half a star up, an empty one half a star down. Ratings also slip after
 * a bad season and with age late in a career.
 */
import { NEUTRAL_CAR, type CarSetup, type RaceState, type TrackKind } from '../sim';
import { playerCar, position } from '../sim';

export type RatingKey =
  'short' | 'intermediate' | 'superspeedway' | 'drafting' | 'tireSaving' | 'racecraft' | 'restarts';

export const RATING_KEYS: readonly RatingKey[] = [
  'short',
  'intermediate',
  'superspeedway',
  'drafting',
  'tireSaving',
  'racecraft',
  'restarts',
];

export type Ratings = Record<RatingKey, number>;

export interface DriverCareer {
  ratings: Ratings;
  /** Progress toward the next half star, -1 to 1. */
  progress: Ratings;
  age: number;
}

export const MIN_STARS = 0.5;
export const MAX_STARS = 5;

export const DRIVER = {
  /** A new driver's age and stars in every rating. */
  startAge: 19,
  startStars: 1.5,
  /** The stars that give a neutral car. */
  neutralStars: 2.5,
  /** Per star from neutral: corner speed (track-type rating). */
  grip: 0.003,
  /** Per star: draft bonus. */
  draft: 0.04,
  /** Per star: tire wear, less per star up. */
  tireWear: 0.05,
  /** Per star: damage taken (racecraft), less per star up. */
  damage: 0.05,
  /** Per star: launch window at the start and restarts. */
  launch: 0.15,
  /** Track-type progress for a finish: win, top 3, top 5, top 10, top half. */
  finish: [1, 0.7, 0.5, 0.3, 0.15],
  /** Drafting progress per minute in the draft, and the most per race. */
  draftPerMinute: 0.2,
  draftMax: 0.5,
  /** Tire saving: finish with at least this much tire left (not on Rookie). */
  tireLeft: 35,
  tireProgress: 0.3,
  /** Racecraft: per pass, the most per race, per contact taken off, the floor. */
  perPass: 0.04,
  passMax: 0.4,
  perContact: 0.05,
  racecraftFloor: -0.2,
  /** Restarts: per spot gained on a restart, and the most per race. */
  perRestartGain: 0.15,
  restartMax: 0.5,
  /** Average finish in the back share of the field counts as a bad season. */
  badSeason: 0.6,
  /** A bad season takes this off each track-type progress bar. */
  badSeasonProgress: 0.6,
  /** From this age the highest rating drops half a star each season, two from `ageTwice`. */
  ageDecline: 35,
  ageTwice: 40,
} as const;

const all = (n: number): Ratings => ({
  short: n,
  intermediate: n,
  superspeedway: n,
  drafting: n,
  tireSaving: n,
  racecraft: n,
  restarts: n,
});

export function newDriver(
  stars: number = DRIVER.startStars,
  age: number = DRIVER.startAge,
): DriverCareer {
  return { ratings: all(stars), progress: all(0), age };
}

const clampStars = (n: number) => Math.min(MAX_STARS, Math.max(MIN_STARS, n));
const half = (n: number) => Math.round(n * 2) / 2;

/** The overall star rating: the average, to the nearest half star. */
export function overall(r: Ratings): number {
  return clampStars(half(RATING_KEYS.reduce((a, k) => a + r[k], 0) / RATING_KEYS.length));
}

/** The rating for a kind of track. */
export function trackRating(r: Ratings, kind: TrackKind): number {
  return r[kind];
}

/** What the driver's ratings do to the car at this kind of track. */
export function driverSetup(r: Ratings, kind: TrackKind): CarSetup {
  const d = (n: number) => n - DRIVER.neutralStars;
  return {
    ...NEUTRAL_CAR,
    grip: 1 + DRIVER.grip * d(r[kind]),
    draft: 1 + DRIVER.draft * d(r.drafting),
    tireWear: 1 - DRIVER.tireWear * d(r.tireSaving),
    damage: 1 - DRIVER.damage * d(r.racecraft),
    launch: 1 + DRIVER.launch * d(r.restarts),
  };
}

/** Add progress to a rating; full or empty bars move it half a star. */
function addProgress(d: DriverCareer, key: RatingKey, amount: number): void {
  let p = d.progress[key] + amount;
  let stars = d.ratings[key];
  while (p >= 1 && stars < MAX_STARS) {
    stars += 0.5;
    p -= 1;
  }
  while (p <= -1 && stars > MIN_STARS) {
    stars -= 0.5;
    p += 1;
  }
  // Capped at either end, the bar stops there.
  if (stars >= MAX_STARS) p = Math.min(p, 0);
  if (stars <= MIN_STARS) p = Math.max(p, 0);
  d.ratings[key] = stars;
  d.progress[key] = Math.max(-1, Math.min(1, p));
}

/** What a race did for each rating, as progress. */
export interface RaceGrowth {
  position: number;
  gains: Partial<Ratings>;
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
  if (
    race.config.difficulty !== 'rookie' &&
    !race.player.out &&
    race.player.tire >= DRIVER.tireLeft
  ) {
    gains.tireSaving = DRIVER.tireProgress;
  }
  return { position: pos, gains };
}

/** Apply a race's growth. Returns a new driver; the old one is unchanged. */
export function applyGrowth(driver: DriverCareer, growth: RaceGrowth): DriverCareer {
  const d = copy(driver);
  for (const key of RATING_KEYS) {
    const g = growth.gains[key];
    if (g) addProgress(d, key, g);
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
    d.ratings[best] = clampStars(d.ratings[best] - 0.5);
  }
  return d;
}

function copy(d: DriverCareer): DriverCareer {
  return { ratings: { ...d.ratings }, progress: { ...d.progress }, age: d.age };
}
