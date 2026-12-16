/**
 * Sponsors: a deal pays a little every race and sets one goal for each race
 * (a finish, leading a lap, a clean race, making passes). Hit the goal and it
 * pays a bonus. Offers come between seasons; better drivers with more fans get
 * richer ones. Every sponsor is made up.
 */
import { createRng, nextFloat } from '../sim';
import { HOUSE_SPONSOR, type PaintPattern, type Sponsor } from '../data/roster';

/**
 * Before each race the driver picks one of three finish goals (Nolan,
 * 2026-12-08, like NASCAR 26): Easy, Regular or Hard. The sponsor pays only
 * when the goal is met; harder goals pay more. Bigger sponsors (a higher
 * `level`) move all three targets up the field and pay more for them.
 */
export type GoalLevel = 'easy' | 'regular' | 'hard';

export const GOAL_LEVELS: readonly GoalLevel[] = ['easy', 'regular', 'hard'];

export const GOAL_NAMES: Record<GoalLevel, string> = {
  easy: 'Easy',
  regular: 'Regular',
  hard: 'Hard',
};

export interface SponsorGoal {
  level: GoalLevel;
  /** Finish here or better. */
  target: number;
  /** Paid if the goal is met. */
  bonus: number;
}

export interface SponsorDeal {
  sponsor: Sponsor;
  /** What the Regular goal pays; Easy pays less and Hard more (`SPONSOR.pay`). */
  bonus: number;
  /** How big the sponsor is, 0 to 1: bigger ones set harder goals. */
  level: number;
  /** Seasons left on the deal, counting this one. */
  seasons: number;
}

export interface GoalResult {
  position: number;
  /** Knocked out of the race. */
  out: boolean;
}

export const SPONSOR = {
  /** The Regular goal's pay at appeal 0 and 1 in the regional tour; series scale it by `pay`. */
  bonusMin: 4,
  bonusMax: 16,
  offers: 3,
  /** Each goal's pay against the Regular goal's. */
  pay: { easy: 0.4, regular: 1, hard: 2 } as Record<GoalLevel, number>,
  /**
   * Targets from the expected finish (the grid spot): Easy is a few spots
   * worse than it, Regular and Hard a share of it. A level-1 sponsor moves
   * each one up by `levelShift` spots.
   */
  easyBehind: 3,
  /** Easy asks for this share of the field or better at least. */
  easyFloor: 0.75,
  regularShare: 0.75,
  hardShare: 0.45,
  levelShift: { easy: 3, regular: 2, hard: 2 } as Record<GoalLevel, number>,
} as const;

const s = (
  name: string,
  primary: string,
  secondary: string,
  mark: Sponsor['mark'],
  pattern: PaintPattern,
): Sponsor => ({ name, primary, secondary, mark, pattern });

/** Sponsors that can make the player an offer. Each one's colors paint the car. */
export const SPONSOR_POOL: readonly Sponsor[] = [
  s('Brightwater Pools', '#00a6c8', '#ffd23f', 'ring', 'twin'),
  s('Summit Auto Glass', '#2d4fd6', '#f1f0ea', 'chevron', 'roof'),
  s('Big Oak Insurance', '#2bb673', '#1d2024', 'diamond', 'stripe'),
  s('Lucky Horseshoe Diner', '#cf2a22', '#ffd23f', 'dot', 'twin'),
  s('Redwood Pet Food', '#8a1c2b', '#f1f0ea', 'stripe', 'stripe'),
  s('Wildflower Honey', '#ffb000', '#7a3cff', 'bars', 'twin'),
  s('Ridgeline Trucking', '#1d2024', '#ff8a00', 'split', 'roof'),
  s('Starlight Drive-In', '#3b3d70', '#ffd23f', 'chevron', 'stripe'),
  s('Copper Kettle Chili', '#c07a2c', '#1d2024', 'ring', 'roof'),
  s('Meadowlark Bakery', '#f08a5d', '#f1f0ea', 'diamond', 'stripe'),
];

/**
 * A sponsor's current look. Saves keep a copy of the sponsor; this reads the
 * colors, pattern and logo from the pool by name, so saved deals pick up
 * changes to the art.
 */
export function sponsorLook(sponsor: Sponsor): Sponsor {
  if (sponsor.name === HOUSE_SPONSOR.name) return HOUSE_SPONSOR;
  return SPONSOR_POOL.find((p) => p.name === sponsor.name) ?? sponsor;
}

/** A small one-season deal with the house sponsor (tests and old saves). */
export function firstDeal(): SponsorDeal {
  return { sponsor: HOUSE_SPONSOR, bonus: SPONSOR.bonusMin, level: 0, seasons: 1 };
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/**
 * Offers between seasons. `appeal` is 0 to 1: how attractive the driver is
 * (fans, rep, stars). `pay` is the series' money scale. Seeded per
 * career and year.
 */
export function sponsorOffers(seed: number, year: number, appeal: number, pay = 1): SponsorDeal[] {
  const rng = createRng((seed ^ Math.imul(year + 7, 0x85ebca6b)) >>> 0);
  const a = Math.min(1, Math.max(0, appeal));
  const pool = [...SPONSOR_POOL];
  const out: SponsorDeal[] = [];
  for (let i = 0; i < SPONSOR.offers && pool.length > 0; i++) {
    const sponsor = pool.splice(Math.floor(nextFloat(rng) * pool.length), 1)[0];
    if (!sponsor) break;
    // Each offer lands somewhere around the driver's appeal.
    const t = Math.min(1, Math.max(0, a + (nextFloat(rng) - 0.5) * 0.3));
    out.push({
      sponsor,
      bonus: roundTo(pay * (SPONSOR.bonusMin + (SPONSOR.bonusMax - SPONSOR.bonusMin) * t), 1),
      level: Math.round(t * 100) / 100,
      seasons: 1 + Math.floor(nextFloat(rng) * 3),
    });
  }
  return out;
}

/**
 * The three goals for a race. `expected` is where the driver is expected to
 * finish (the grid spot does). Hard always asks for more than Regular and
 * Regular more than Easy; from the front row Hard is the win.
 */
export function raceGoals(
  deal: SponsorDeal,
  expected: number,
  fieldSize: number,
): Record<GoalLevel, SponsorGoal> {
  const lv = Math.min(1, Math.max(0, deal.level));
  const clamp = (n: number) => Math.min(fieldSize, Math.max(1, Math.round(n)));
  const shift = (g: GoalLevel) => Math.round(SPONSOR.levelShift[g] * lv);
  // Build from the top so the three goals are always three different finishes:
  // starting near the front, Hard is the win and Regular and Easy step back
  // a spot or more behind it (never two buttons that both ask for a win).
  const hard = clamp(expected * SPONSOR.hardShare - shift('hard'));
  const regular = Math.max(hard + 1, clamp(expected * SPONSOR.regularShare - shift('regular')));
  // Easy never lets you finish in the back quarter (Dec 16, the playtest critic: from 24th of
  // 24 it was "24th or better", free money).
  const easyCap = Math.round(fieldSize * SPONSOR.easyFloor);
  const easy = Math.max(
    regular + 1,
    clamp(Math.min(easyCap, expected + SPONSOR.easyBehind) - shift('easy')),
  );
  const pay = (g: GoalLevel) => Math.max(1, roundTo(deal.bonus * SPONSOR.pay[g], 1));
  return {
    easy: { level: 'easy', target: easy, bonus: pay('easy') },
    regular: { level: 'regular', target: regular, bonus: pay('regular') },
    hard: { level: 'hard', target: hard, bonus: pay('hard') },
  };
}

export function goalMet(goal: SponsorGoal, r: GoalResult): boolean {
  return !r.out && r.position <= goal.target;
}

const ordinal = (n: number) => {
  const sfx = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${sfx}`;
};

/** The goal in plain words, for the hub and the results screen. */
export function goalText(goal: Pick<SponsorGoal, 'target'>): string {
  return goal.target === 1 ? 'Win the race' : `Finish ${ordinal(goal.target)} or better`;
}

/** The target alone, for the goal buttons: "14th", "Win". */
export function goalSpot(goal: Pick<SponsorGoal, 'target'>): string {
  return goal.target === 1 ? 'Win' : ordinal(goal.target);
}

/** What the sponsor pays for a race: the goal's pay if it was met, else nothing. */
export function sponsorPay(goal: SponsorGoal, r: GoalResult): number {
  return goalMet(goal, r) ? goal.bonus : 0;
}
