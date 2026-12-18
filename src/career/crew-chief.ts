/**
 * Crew chiefs, hired and fired between seasons like Retro Bowl's coordinators.
 * Each has a star rating, a specialty and a salary. A good one gives the car a
 * small speed bonus from setups, boosts the driver's rating in the specialty
 * while on the team, makes that rating grow faster, and has a tip before each
 * race. All names are made up.
 */
import { createRng, nextFloat, NEUTRAL_CAR, type CarSetup, type TrackKind } from '../sim';
import { MAX_RATING, ratingFor, type RatingKey, type Ratings } from './driver';

export type Specialty = Exclude<RatingKey, 'restarts'>;

export const SPECIALTIES: readonly Specialty[] = [
  'short',
  'intermediate',
  'superspeedway',
  'drafting',
  'racecraft',
];

export interface CrewChief {
  id: string;
  name: string;
  /** 1 to 5, in half stars. */
  stars: number;
  specialty: Specialty;
  /** Paid per season, out of race winnings. */
  salary: number;
  age: number;
}

export const CREW_CHIEF = {
  /** Car speed per star, from better setups. */
  speedPerStar: 0.0004,
  /** Stars added to the driver's specialty rating: this share of the chief's stars, in half stars. */
  boostShare: 0.2,
  /** Progress in the specialty grows this much faster per star. */
  growthPerStar: 0.15,
  /**
   * A season's salary: this times stars squared, times the series' pay (Nolan, Dec 18: hiring
   * should cost much more, paid in full when you hire, mid-season too). A 5-star chief is 200 CC
   * a season in the regional tour and 800 in the Premier Series.
   */
  salaryPerStar2: 8,
  /** How many chiefs are on the hiring list at a time. */
  marketSize: 4,
  /** What a fresh hiring list costs (Refresh hires). */
  refreshCost: 2,
  /** Every driver starts with a chief this good, who works for nothing. */
  starterStars: 0.5,
  /** Car speed at a track of the chief's specialty (short, intermediate, superspeedway). */
  specialtySpeed: 0.005,
} as const;

const FIRST = [
  'Walt',
  'Dale',
  'Rosa',
  'Hank',
  'Lyle',
  'June',
  'Clay',
  'Marty',
  'Toni',
  'Gus',
  'Earl',
  'Nadine',
  'Bud',
  'Ike',
  'Vera',
  'Royce',
  'Dot',
  'Wes',
  'Cal',
  'Ada',
];
const LAST = [
  'Pruitt',
  'Haskins',
  'Delgado',
  'Tibbs',
  'Vance',
  'Okafor',
  'Brannon',
  'Lusk',
  'Whitaker',
  'Mabry',
  'Coker',
  'Ferrell',
  'Gaines',
  'Kilgore',
  'Sutter',
  'Ybarra',
];

/** A chief's salary for a season in a series with this `pay` (the series' money scale). */
export function salaryFor(stars: number, pay = 1): number {
  return Math.round(CREW_CHIEF.salaryPerStar2 * stars * stars * pay);
}

/**
 * The crew chiefs on the market for a season. Seeded, so the same career and
 * year always offer the same list. Better chiefs show up as the player rises.
 */
export function crewChiefMarket(
  seed: number,
  year: number,
  bestStars = 3.5,
  refresh = 0,
  pay = 1,
): CrewChief[] {
  const rng = createRng(
    (seed ^ Math.imul(year + 1, 0x9e3779b1) ^ Math.imul(refresh, 0x85ebca6b)) >>> 0,
  );
  const pick = <T>(list: readonly T[]): T => list[Math.floor(nextFloat(rng) * list.length)] as T;
  const out: CrewChief[] = [];
  const used = new Set<string>();
  while (out.length < CREW_CHIEF.marketSize) {
    // One of each surname on a list (the playtest critic met three Delgados).
    const last = pick(LAST);
    const name = `${pick(FIRST)} ${last}`;
    if (used.has(last)) continue;
    used.add(last);
    // From 1 star up to the best on offer, in half stars.
    const steps = Math.round((bestStars - 1) * 2);
    const stars = 1 + Math.floor(nextFloat(rng) * (steps + 1)) / 2;
    out.push({
      id: refresh > 0 ? `cc-${year}-${refresh}-${out.length}` : `cc-${year}-${out.length}`,
      name,
      stars,
      specialty: pick(SPECIALTIES),
      salary: salaryFor(stars, pay),
      age: 34 + Math.floor(nextFloat(rng) * 30),
    });
  }
  return out;
}

/**
 * The half-star chief every career starts with until the player hires one: a
 * family friend who works for nothing. Seeded, so a career always has the same one.
 */
export function starterChief(seed: number): CrewChief {
  const rng = createRng((seed ^ 0x51ed27a3) >>> 0);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(nextFloat(rng) * list.length)] as T;
  return {
    id: 'cc-starter',
    name: `${pick(FIRST)} ${pick(LAST)}`,
    stars: CREW_CHIEF.starterStars,
    specialty: pick(SPECIALTIES),
    salary: 0,
    age: 58 + Math.floor(nextFloat(rng) * 12),
  };
}

/** A chief's portrait, from the name: a face number (see `faceLook`), a cap or not, gray hair with age. */
export function chiefLook(chief: CrewChief): { face: number; cap: boolean; older: boolean } {
  let h = 7;
  for (const ch of chief.name) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return { face: h % 48, cap: (h >>> 8) % 3 === 0, older: chief.age >= 55 };
}

/** Stars the chief adds to the driver's specialty rating. */
export function chiefBoost(chief: CrewChief): number {
  return Math.round(chief.stars * CREW_CHIEF.boostShare * 2) / 2;
}

/** Rating points the chief adds to the specialty: the boost's stars at 12 points a star. */
export function chiefPoints(chief: CrewChief): number {
  return ratingFor(3 + chiefBoost(chief)) - ratingFor(3);
}

/** The driver's ratings with the chief's boost in the specialty. */
export function boostedRatings(r: Ratings, chief: CrewChief | null): Ratings {
  if (!chief) return r;
  const boost = chiefPoints(chief);
  return { ...r, [chief.specialty]: Math.min(MAX_RATING, r[chief.specialty] + boost) };
}

/**
 * The setup bonus: a little more speed, and more at the chief's kind of track
 * (`specialtySpeed`, when `kind` is given).
 */
export function chiefSetup(chief: CrewChief | null, kind?: TrackKind): CarSetup {
  if (!chief) return NEUTRAL_CAR;
  const home = kind !== undefined && chief.specialty === kind ? CREW_CHIEF.specialtySpeed : 0;
  return { ...NEUTRAL_CAR, speed: 1 + CREW_CHIEF.speedPerStar * chief.stars + home };
}

/** Faster growth in the specialty: scale a race's progress gains. */
export function chiefGrowth(gains: Partial<Ratings>, chief: CrewChief | null): Partial<Ratings> {
  if (!chief) return gains;
  const g = gains[chief.specialty];
  if (g === undefined || g <= 0) return gains;
  return { ...gains, [chief.specialty]: g * (1 + CREW_CHIEF.growthPerStar * chief.stars) };
}

/** A short tip before the race, from the chief's specialty and the track. */
export function chiefTip(chief: CrewChief, kind: TrackKind): string {
  if (chief.specialty === kind) {
    switch (kind) {
      case 'short':
        return 'Short tracks still want a lift. Dive low into the turns and roll it up on exit.';
      case 'intermediate':
        return 'Drop a lane right at turn-in and drift up on the way out. Flat out all lap.';
      case 'superspeedway':
        return 'Stay in line and wait. The race is won in the last two laps.';
    }
  }
  switch (chief.specialty) {
    case 'drafting':
      return 'Tuck in behind someone on the straights. The draft does the work.';
    case 'racecraft':
      return 'Clean passes only. Damage will cost you more than one spot.';
    default:
      return kind === 'superspeedway'
        ? 'Keep it out of trouble. Pack racing is a long game.'
        : 'Hit your marks in the turns and the spots will come.';
  }
}
