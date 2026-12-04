/**
 * Team facilities and money: what each shop level costs, what it does to the
 * player's car, and how the fan zone grows the purse. Level 5 is a neutral car
 * (the one quick races use); a small team at level 2 or 3 starts a little slow.
 */
import type { CarSetup } from '../sim';
import type { Facilities } from '../data/tour';

export type FacilityKey = keyof Facilities;

export const FACILITY_KEYS: readonly FacilityKey[] = ['engine', 'chassis', 'body', 'fanZone'];

export const MAX_LEVEL = 10;
/** The level that gives a neutral car. */
export const NEUTRAL_LEVEL = 5;

/** Cost to buy each level, by the level bought (index 2 buys level 2). */
export const UPGRADE_COST = [
  0, 0, 20_000, 30_000, 45_000, 65_000, 90_000, 120_000, 160_000, 210_000, 270_000,
];

/** Per level away from the neutral level. */
export const FACILITY = {
  /** Engine shop: top speed on Gas. */
  speed: 0.0015,
  /** Chassis shop: tire wear, less per level up. */
  tireWear: 0.04,
  /** Chassis shop: draft bonus. */
  draft: 0.03,
  /** Body shop: damage taken, less per level up. */
  damage: 0.06,
  /** Fan zone: prize money per level above 1. */
  purse: 0.04,
} as const;

/** What the next level of a facility costs, or null at the top. */
export function upgradeCost(level: number): number | null {
  if (level >= MAX_LEVEL) return null;
  return UPGRADE_COST[Math.max(1, Math.floor(level)) + 1] ?? null;
}

/** Buy one level. Returns the new facilities and money, or null if it can't be bought. */
export function upgrade(
  facilities: Facilities,
  money: number,
  key: FacilityKey,
): { facilities: Facilities; money: number } | null {
  const cost = upgradeCost(facilities[key]);
  if (cost === null || cost > money) return null;
  return { facilities: { ...facilities, [key]: facilities[key] + 1 }, money: money - cost };
}

/** The player's car from the team's shops. */
export function carSetup(f: Facilities): CarSetup {
  const d = (level: number) => level - NEUTRAL_LEVEL;
  return {
    speed: 1 + FACILITY.speed * d(f.engine),
    tireWear: 1 - FACILITY.tireWear * d(f.chassis),
    draft: 1 + FACILITY.draft * d(f.chassis),
    damage: 1 - FACILITY.damage * d(f.body),
    grip: 1,
    launch: 1,
  };
}

/** Prize money multiplier from the fan zone. */
export function purseScale(f: Facilities): number {
  return 1 + FACILITY.purse * (f.fanZone - 1);
}
