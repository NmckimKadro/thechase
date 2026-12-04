/**
 * Balance numbers, ported unchanged from the prototype. docs/TUNING.md documents
 * each one; change both together, and run the balance test before and after.
 */
/** The sim always steps at 60 Hz, whatever the screen's refresh rate. */
export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

export const CAR_LENGTH = 13;
export const CAR_WIDTH = 7;
/** Base speed in track units per second (shown as about 172 mph). */
export const BASE_SPEED = 88;
export const MPH_AT_BASE = 172;

/** Bumper to bumper: the trailing car stops this far behind, center to center. */
export const BUMPER_GAP = CAR_LENGTH + 0.4;
/** Overlap up to this is fixed in one tick (normal bumper riding). */
export const TUCK_IN_INSTANT = 0.8;
/** Bigger overlaps, from merging just behind a car, ease out at this many units per second. */
export const TUCK_IN_RATE = 30;
/** Drafting works when the car ahead in your lane is closer than this. */
export const DRAFT_RANGE = 45;
/** A lane change is blocked when a car in the target lane is in this window (door to door). */
export const SIDE_BEHIND = 7;
export const SIDE_AHEAD = 9;

export const COUNTDOWN_SECONDS = 3;
export const COUNTDOWN_SPEED = 40;
/** Grid layout: distance from the front row to the line, and between rows. */
export const GRID_FRONT_GAP = 130;
export const GRID_ROW_GAP = 18;

export const PLAYER = {
  push: 1.06,
  draft: 1.04,
  slingshot: 1.16,
  slingshotSeconds: 1.7,
  bump: 1.03,
  launchBoost: 1.08,
  launchAccel: 60,
  perfectLaunchSeconds: 1.3,
  goodJumpSeconds: 0.9,
  /** Pressing Push within this many seconds before green (and holding it) is a perfect launch. */
  perfectLaunchWindow: 0.4,
  /** Pressing Push this soon after green still gives a good jump. */
  goodJumpWindow: 0.3,
  meterFillDraft: 55,
  meterFillBump: 80,
  meterDecay: 12,
  gripBase: 0.92,
  gripFromTires: 0.08,
  tireWearPush: 1.7,
  tireWearCruise: 0.3,
  contactSpeed: 0.72,
  contactOtherSpeed: 0.92,
  contactTireLoss: 8,
  contactSpinSeconds: 0.7,
} as const;

export const AI = {
  rookiePaceMin: 0.94,
  rookiePaceSpread: 0.04,
  proPaceMin: 0.972,
  proPaceSpread: 0.035,
  draft: 1.03,
  bumpedBoost: 1.03,
  bumpedSeconds: 0.4,
  moveOverAfterRookie: 0.6,
  moveOverAfterPro: 1.6,
} as const;

export const ACCEL = 30;
export const BRAKE = 45;
export const SPIN_SPEED = 0.5;
/** Lanes per second when changing lanes. */
export const LANE_CHANGE_RATE = 3.5;

/**
 * Contact and damage. Damage (0-100) only hurts the player's aero: top speed
 * drops by up to `aero` at 100. Rookie damage is cosmetic; Legend damage can
 * end your race. Everything is repaired after the race.
 */
export const DAMAGE = {
  rookie: { scale: 1, aero: 0, canEndRace: false },
  pro: { scale: 0.7, aero: 0.06, canEndRace: false },
  legend: { scale: 1, aero: 0.09, canEndRace: true },
  /** Changing lanes into a car (Pro and up). */
  side: 14,
  /** Closing speed (units/s) above which contact from behind is a dump, not a bump. */
  dumpSpeed: 20,
  dumpBase: 6,
  dumpPerSpeed: 0.8,
  dumpSpinSeconds: 0.9,
  dumpHitSpeed: 0.8,
  dumpHitterSpeed: 0.9,
} as const;
