/**
 * A race as the career and the menus see it: the plan that goes in (the grid,
 * the cars, the laps) and the result that comes out (the order at the flag and
 * what you did). The race itself runs in `src/chase/` (`runFor` turns a plan
 * into the 3D race, `resultOf` turns the finished race back into a result).
 * Pure data, no DOM.
 */
import type { Track } from './track';
import type { TrackSetup } from './setup';

export type Difficulty = 'rookie' | 'pro' | 'legend';

/**
 * How an AI driver races (`CHASE.styles`): clean gives room, aggressive brakes
 * late and leaves less of a gap, a blocker moves over on a car coming up
 * behind, a rookie is uneven lap to lap.
 */
export type DriverStyle = 'clean' | 'aggressive' | 'blocker' | 'rookie';
export const DRIVER_STYLES: readonly DriverStyle[] = ['clean', 'aggressive', 'blocker', 'rookie'];

/** An AI driver in a race: a star rating (0.5 to 5, half steps), a style and the team's car. */
export interface DriverTraits {
  rating: number;
  style: DriverStyle;
  /** Top speed from the team's car (its shops) over a stock car: `teamCarPace` in career/facilities.ts. */
  car?: number;
  /** Corner grip × from the team's chassis and the driver's rating (career races). */
  grip?: number;
  /** Rounds the team's setup misses the ideal by, + loose, - tight (Legend career): `career/balance.ts`. */
  balance?: number;
}

/**
 * Multipliers on the player's car, from the team's shops, the driver's
 * ratings and the crew chief (see `src/career/facilities.ts`). 1 is a neutral
 * car, which quick races use.
 */
export interface CarSetup {
  /** Top speed (engine shop, the chief's specialty, the team's strength). */
  speed: number;
  /** Corner grip (chassis shop, the driver's rating for the track type). */
  grip: number;
  /** Damage taken (body shop, racecraft): under 1 takes less. */
  damage: number;
}

export const NEUTRAL_CAR: CarSetup = { speed: 1, grip: 1, damage: 1 };

/** Two setups together (the team's car and the driver), multiplied. */
export function combineSetups(a: CarSetup, b: CarSetup): CarSetup {
  return { speed: a.speed * b.speed, grip: a.grip * b.grip, damage: a.damage * b.damage };
}

/** A race to run: the grid, the cars and how long it is. */
export interface RaceConfig {
  seed: number;
  difficulty: Difficulty;
  laps: number;
  track: Track;
  /** Your grid slot, 0 for pole. The grid is double file. */
  playerSlot: number;
  /** The AI cars' numbers, in grid order (your slot skipped). */
  aiNumbers: readonly string[];
  /** The AI cars' drivers and cars, in the same order. */
  aiTraits: readonly DriverTraits[];
  /** Car numbers of your rivals (career): they race you hard. */
  rivals?: readonly string[];
  /** Your car: what the team's shops, your ratings and the chief give it. Missing is a neutral car. */
  car?: CarSetup;
  /** Your car setup (the slider): balanced when missing. Not on superspeedways or road courses. */
  setup?: TrackSetup;
  /**
   * Tight or loose (Legend career, `career/balance.ts`): your setting, the
   * rounds it misses the ideal by (+ loose, - tight) and the radio's read.
   */
  balance?: { setting: number; miss: number; read: 0 | 1 | 2 };
}

/** Cars in the race, yours included. */
export function fieldOf(config: Pick<RaceConfig, 'aiNumbers'>): number {
  return config.aiNumbers.length + 1;
}

/** What you did in a race, for the results, the career and Skill. */
export interface RaceStats {
  /** Spots gained under green (lost spots don't take them away). */
  passes: number;
  /** Laps you led at the line. */
  lapsLed: number;
  /** Car numbers that led a lap at the line (yours included when you did). */
  leaders: string[];
  /** Contacts you were part of. */
  contacts: number;
  /** Car numbers you made contact with, once per contact. */
  hits: string[];
  /** Car numbers you spun. */
  wrecked: string[];
  /** Seconds in the draft under green. */
  draftSeconds: number;
  /** Your fastest and last timed lap in seconds, or 0. */
  bestLap: number;
  lastLap: number;
  /** The fastest green lap by any other car, or 0 (Skill's pace yardstick). */
  fieldBest: number;
  cautions: number;
  /** Spots gained in the first seconds after each restart. */
  restartGains: number;
}

export function emptyStats(): RaceStats {
  return {
    passes: 0,
    lapsLed: 0,
    leaders: [],
    contacts: 0,
    hits: [],
    wrecked: [],
    draftSeconds: 0,
    bestLap: 0,
    lastLap: 0,
    fieldBest: 0,
    cautions: 0,
    restartGains: 0,
  };
}

/** A finished race. */
export interface RaceResult {
  config: RaceConfig;
  /** Car numbers at the flag, the winner first. Out on damage, you're last. */
  order: string[];
  /** Your car's number in `order`. */
  playerNumber: string;
  /** Your finish, 1 for a win. */
  position: number;
  /** Your race ended on damage (Legend). */
  out: boolean;
  /** Laps the race ran. */
  laps: number;
  /** Your damage at the flag, 0 to 100. */
  damage: number;
  /** Seconds from the start to your flag. */
  seconds: number;
  stats: RaceStats;
}
