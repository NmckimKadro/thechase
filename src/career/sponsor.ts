/**
 * Sponsors: a deal pays a little every race and sets one goal for each race
 * (a finish, leading a lap, a clean race, making passes). Hit the goal and it
 * pays a bonus. Offers come between seasons; better drivers with more fans get
 * richer ones. Every sponsor is made up.
 */
import { createRng, nextFloat } from '../sim';
import { HOUSE_SPONSOR, type PaintPattern, type Sponsor } from '../data/roster';

export type GoalKind = 'finish' | 'led' | 'clean' | 'passes';

export interface SponsorGoal {
  kind: GoalKind;
  /** finish: this position or better. passes: at least this many. Others: unused. */
  target: number;
  bonus: number;
}

export interface SponsorDeal {
  sponsor: Sponsor;
  /** Paid every race. */
  perRace: number;
  /** A goal's bonus at normal difficulty; harder goals pay more. */
  bonus: number;
  /** Seasons left on the deal, counting this one. */
  seasons: number;
}

export interface GoalResult {
  position: number;
  lapsLed: number;
  contacts: number;
  passes: number;
  /** Knocked out of the race. */
  out: boolean;
}

export const SPONSOR = {
  /** The first deal of a career. */
  startPerRace: 1_000,
  startBonus: 2_500,
  /** Offers at appeal 0 and 1 (between, scaled) in the regional tour; series scale them by `pay`. */
  perRaceMin: 1_000,
  perRaceMax: 5_000,
  bonusMin: 2_000,
  bonusMax: 10_000,
  offers: 3,
  /** Goal odds, in order: finish, led, clean, passes. */
  odds: [0.5, 0.15, 0.15, 0.2],
  /** Finish targets the goal can ask for. */
  finishTargets: [1, 3, 5, 10, 15, 20],
  passTargets: [5, 8, 12],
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

/** The deal a new career starts with: the house sponsor. */
export function firstDeal(): SponsorDeal {
  return {
    sponsor: HOUSE_SPONSOR,
    perRace: SPONSOR.startPerRace,
    bonus: SPONSOR.startBonus,
    seasons: 1,
  };
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/**
 * Offers between seasons. `appeal` is 0 to 1: how attractive the driver is
 * (fans, fan zone, results). `pay` is the series' money scale. Seeded per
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
      perRace: roundTo(
        pay * (SPONSOR.perRaceMin + (SPONSOR.perRaceMax - SPONSOR.perRaceMin) * t),
        500,
      ),
      bonus: roundTo(pay * (SPONSOR.bonusMin + (SPONSOR.bonusMax - SPONSOR.bonusMin) * t), 500),
      seasons: 1 + Math.floor(nextFloat(rng) * 3),
    });
  }
  return out;
}

/**
 * The goal for one race. `expected` is where the driver is expected to finish
 * (the grid spot does). Seeded per career and round, so a reload gives the
 * same goal.
 */
export function raceGoal(
  deal: SponsorDeal,
  seed: number,
  round: number,
  expected: number,
  fieldSize: number,
): SponsorGoal {
  const rng = createRng((seed ^ Math.imul(round + 13, 0xc2b2ae35)) >>> 0);
  const roll = nextFloat(rng);
  const [pFinish, pLed, pClean] = SPONSOR.odds;
  if (roll < pFinish) {
    // A step better than expected, from the list of round numbers.
    const want = Math.max(1, Math.round(expected * 0.7));
    const targets = SPONSOR.finishTargets.filter((t) => t <= fieldSize);
    const target = targets.find((t) => t >= want) ?? targets[targets.length - 1] ?? 1;
    const hard = target === 1 ? 2 : target <= 3 ? 1.5 : target <= 5 ? 1.2 : 1;
    return { kind: 'finish', target, bonus: roundTo(deal.bonus * hard, 500) };
  }
  if (roll < pFinish + pLed) return { kind: 'led', target: 1, bonus: deal.bonus };
  if (roll < pFinish + pLed + pClean) return { kind: 'clean', target: 0, bonus: deal.bonus };
  const i = Math.floor(nextFloat(rng) * SPONSOR.passTargets.length);
  const target = SPONSOR.passTargets[i] ?? 5;
  return { kind: 'passes', target, bonus: roundTo(deal.bonus * (target >= 12 ? 1.3 : 1), 500) };
}

export function goalMet(goal: SponsorGoal, r: GoalResult): boolean {
  if (r.out) return false;
  switch (goal.kind) {
    case 'finish':
      return r.position <= goal.target;
    case 'led':
      return r.lapsLed >= 1;
    case 'clean':
      return r.contacts === 0;
    case 'passes':
      return r.passes >= goal.target;
  }
}

/** The goal in plain words, for the hub and the results screen. */
export function goalText(goal: SponsorGoal): string {
  switch (goal.kind) {
    case 'finish':
      return goal.target === 1 ? 'Win the race' : `Finish in the top ${goal.target}`;
    case 'led':
      return 'Lead a lap';
    case 'clean':
      return 'Finish without contact';
    case 'passes':
      return `Make ${goal.target} passes`;
  }
}

/** What the sponsor pays for a race: the race fee, plus the bonus if the goal was hit. */
export function sponsorPay(deal: SponsorDeal, goal: SponsorGoal, r: GoalResult): number {
  return deal.perRace + (goalMet(goal, r) ? goal.bonus : 0);
}
