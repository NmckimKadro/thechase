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
export const UPGRADE_COST = [0, 0, 20, 30, 45, 65, 90, 120, 160, 210, 270];

/** Per level away from the neutral level. */
export const FACILITY = {
  /** Engine shop: top speed on Gas. */
  speed: 0.0015,
  /** Chassis shop: corner speed (handling). */
  grip: 0.002,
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
    draft: 1 + FACILITY.draft * d(f.chassis),
    damage: 1 - FACILITY.damage * d(f.body),
    grip: 1 + FACILITY.grip * d(f.chassis),
    launch: 1,
  };
}

/** Prize money multiplier from the fan zone. */
export function purseScale(f: Facilities): number {
  return 1 + FACILITY.purse * (f.fanZone - 1);
}

/**
 * Running costs: what each shop costs per race at each level (index = level),
 * before the series' pay scale. Shops up to the neutral level run free; the
 * top levels cost the most, so a maxed shop needs top finishes to pay for it.
 */
export const RUNNING_COST = [0, 0, 0, 0, 0, 0, 0.4, 0.9, 1.6, 2.5, 3.6];

/** The team's shop bills for one race, scaled by the series' pay. */
export function shopBills(f: Facilities, pay = 1): number {
  let total = 0;
  for (const key of FACILITY_KEYS) total += RUNNING_COST[Math.floor(f[key])] ?? 0;
  return Math.round(total * pay);
}

/** Upkeep: how each shop wears between seasons. */
export const UPKEEP = {
  /** Wear added to every shop at the end of a season; a full point drops a level. */
  perSeason: 0.35,
  /** Extra wear for a shop that hasn't been upgraded in this many seasons. */
  staleAfter: 2,
  stale: 0.35,
} as const;

/** The state of a team's shops over a career. */
export interface Shop {
  facilities: Facilities;
  /** Wear toward losing a level, 0 to 1. */
  wear: Record<FacilityKey, number>;
  /** The season each shop was last upgraded (0: never). */
  upgradedIn: Record<FacilityKey, number>;
}

export function newShop(facilities: Facilities): Shop {
  return {
    facilities: { ...facilities },
    wear: { engine: 0, chassis: 0, body: 0, fanZone: 0 },
    upgradedIn: { engine: 0, chassis: 0, body: 0, fanZone: 0 },
  };
}

/** Buy a level in a season: also clears that shop's wear. */
export function upgradeShop(
  shop: Shop,
  money: number,
  key: FacilityKey,
  year: number,
): { shop: Shop; money: number } | null {
  const bought = upgrade(shop.facilities, money, key);
  if (!bought) return null;
  return {
    shop: {
      facilities: bought.facilities,
      wear: { ...shop.wear, [key]: 0 },
      upgradedIn: { ...shop.upgradedIn, [key]: year },
    },
    money: bought.money,
  };
}

/**
 * The end of season `year`: every shop wears a little, and more if it hasn't
 * been upgraded in a while. Full wear drops a level (never below 1).
 */
export function seasonUpkeep(shop: Shop, year: number): { shop: Shop; dropped: FacilityKey[] } {
  const facilities = { ...shop.facilities };
  const wear = { ...shop.wear };
  const dropped: FacilityKey[] = [];
  for (const key of FACILITY_KEYS) {
    const idle = year - shop.upgradedIn[key];
    let w = wear[key] + UPKEEP.perSeason + (idle >= UPKEEP.staleAfter ? UPKEEP.stale : 0);
    if (w >= 1 && facilities[key] > 1) {
      facilities[key]--;
      dropped.push(key);
      w -= 1;
    }
    wear[key] = Math.min(w, 0.99);
  }
  return { shop: { facilities, wear, upgradedIn: { ...shop.upgradedIn } }, dropped };
}

/**
 * AI cars are faster or slower with their team's shops (Nolan, 2026-12-08),
 * worth about a third of what driver stars are: `perLevel` pace for each level
 * of team rating (the four shops' average) away from the teams of the field's
 * `front` best drivers. Measuring from the front keeps the cars you race for
 * the win, and how hard a race is to win, where they were. A series' best and
 * worst teams are about 4 levels apart: 0.6% pace, half a star of driver.
 */
export const TEAM_CAR = { perLevel: 0.0015, front: 5 } as const;

/** Each AI car's pace from its team's rating, measured from the front-runners' teams. */
export function teamCarPace(cars: readonly { team: number; stars: number }[]): number[] {
  if (cars.length === 0) return [];
  const front = [...cars].sort((a, b) => b.stars - a.stars).slice(0, TEAM_CAR.front);
  const par = front.reduce((a, c) => a + c.team, 0) / front.length;
  return cars.map((c) => TEAM_CAR.perLevel * (c.team - par));
}
