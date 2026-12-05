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
/** The inside/outside choice locks this many seconds before green. */
export const CHOOSE_LOCK = 1;
/** The restart zone starts this far before the line; the leader is inside it when green drops. */
export const RESTART_ZONE = 30;

/**
 * Cautions (Pro and up): a spin, or a random incident somewhere in the field,
 * brings out the yellow. The field slows behind the leader, closes up double
 * file and restarts at the restart zone. Speeds are × BASE.
 */
export const CAUTION = {
  /**
   * Chance per second of an incident in the field, for 20 cars (scales with
   * field size). Same on Pro and Legend: every caution bunches the field
   * back up, like a real race (Nolan, Dec 4).
   */
  incidentRate: { pro: 1 / 600, legend: 1 / 600 },
  /** No new caution in the first this-many seconds of green, or after one ends. */
  greenSeconds: 60,
  /** No new caution once the leader has this many laps or fewer to go. */
  minLapsLeft: 3,
  /** The leader's pace under yellow. */
  pace: 0.55,
  /** Cars behind close up at this much speed (units/s) per unit of gap to their spot. */
  catchUp: 0.6,
  /** Fastest a car runs while closing up. */
  catchMax: 0.95,
  /** Slowest a car runs when it's ahead of its spot. */
  catchMin: 0.3,
  /** Distance between rows of the double-file line. */
  rowGap: 18,
  /** The second car in a row sits this far back, so it stays a spot behind. */
  stagger: 3,
  /** Laps the leader runs under yellow before the restart. */
  laps: 1,
  /** If the field hasn't closed up, it runs more laps under yellow, up to this many. */
  maxLaps: 3,
  /** The field counts as lined up when every car is this close to its spot. */
  formedWithin: 25,
  /** The inside/outside choice locks when the leader is this close to the restart. */
  lockDistance: 60,
} as const;

export const PLAYER = {
  /** Gas held (`race.push`; the button was called Push before Phase 1): × BASE. */
  push: 1.06,
  /** Brake held: slows toward 0.6 × BASE at 30 units/s². */
  brake: 0.6,
  brakeDecel: 30,
  /** Gas off: the car coasts toward 0.7 × BASE, losing 8 units/s each second. */
  coast: 0.7,
  coastDecel: 8,
  draft: 1.04,
  bump: 1.03,
  launchBoost: 1.08,
  launchAccel: 60,
  perfectLaunchSeconds: 1.3,
  goodJumpSeconds: 0.9,
  /** Pressing Gas within this many seconds before green (and holding it) is a perfect launch. */
  perfectLaunchWindow: 0.4,
  /** Pressing Gas this soon after green still gives a good jump. */
  goodJumpWindow: 0.3,
  gripBase: 0.92,
  gripFromTires: 0.08,
  tireWearPush: 1.1,
  tireWearCruise: 0.3,
  /** The wear rates are for a race this long (about 5 laps of the prototype oval); longer races wear slower so a set lasts the race. */
  tireWearDistance: 5000,
  /** Legend: tires wear this much faster, and grip drops up to `falloff` more below `falloffBelow`% life. */
  legendWear: 1.12,
  falloffBelow: 40,
  falloff: 0.04,
  contactSpeed: 0.72,
  contactOtherSpeed: 0.92,
  contactTireLoss: 8,
  contactSpinSeconds: 0.7,
} as const;

export const AI = {
  rookiePaceMin: 0.955,
  rookiePaceSpread: 0.04,
  proPaceMin: 0.968,
  proPaceSpread: 0.035,
  draft: 1.03,
  bumpedBoost: 1.03,
  bumpedSeconds: 0.4,
  moveOverAfterRookie: 0.6,
  moveOverAfterPro: 1.6,
  moveOverAfterLegend: 2.2,
  legendPaceMin: 0.968,
  legendPaceSpread: 0.035,
  /** Legend: blockers and aggressive drivers block, more often. */
  legendBlockRate: 0.6,
  /** Legend: a car you hit holds a grudge this long: it won't move over and it blocks you. */
  grudgeSeconds: 25,
  grudgeBlockRate: 2,
  /** Pace per star of driver rating away from 3 stars (so 5 stars is +0.004). */
  pacePerStar: 0.006,
  /** How the field's styles are mixed when a race isn't given a roster. */
  styleMix: { clean: 0.35, aggressive: 0.25, blocker: 0.2, rookie: 0.2 },
  /** Multiplies the time a car takes to move over when you're on its bumper. */
  moveOverScale: { clean: 0.6, aggressive: 1.5, blocker: 1.3, rookie: 0.5 },
  aggressivePace: 0.002,
  /** A career rival races you harder: this much more pace. */
  rivalPace: 0.006,
  /** Rookie difficulty: AI cars carry this share of the corner limit (the player always gets all of it). */
  rookieCorner: 0.985,
  /** How far ahead an AI car looks for a slower car to pass (aggressive looks further). */
  passLook: 30,
  aggressivePassLook: 45,
  /** Rookie-style drivers: pace swings by ±0.5% and they wander lanes about every 7 s. */
  rookieWobble: 0.005,
  rookieWander: 0.15,
  /** A car being lapped moves over after this long, whatever its style. */
  lappedMoveOver: 0.3,
  /** Blockers move into your lane when you're 18 to 40 units back (5 to 27 units of clear road) in the next lane and coming. */
  blockMinGap: 18,
  blockMaxGap: 40,
  blockClosing: 2,
  /** Chance per second of blocking while the conditions hold. */
  blockRate: 0.2,
  blockCooldown: 4,
} as const;

export const ACCEL = 30;
export const BRAKE = 45;
export const SPIN_SPEED = 0.5;
/** Lanes per second when changing lanes. */
export const LANE_CHANGE_RATE = 3.5;

/**
 * The racing line. In the corners the bottom lane is shorter: progress along
 * the track is scaled by 1 - shortcut × (lateral offset / radius). Higher
 * lanes carry more speed: the most a car can carry through a corner is
 * BASE × (cornerLimit + spread × lane / top lane). AI cars lift to that. The
 * player has to manage it with Gas and Brake: get into the corner at or under
 * the limit and Gas holds you right at it. Get in hot and the car goes loose,
 * scrubs below the limit and, after `slideSeconds`, slides up a lane. So the
 * skill is the brake point.
 */
export const LINE = {
  shortcut: 0.25,
  /** Corner limit × BASE on the bottom lane; the top lane gets `spread` more. */
  cornerLimit: 1.0,
  spread: 0.02,
  /** Entering (or dropping a lane in) a corner more than this many units/s over the limit makes the car loose. */
  margin: 1.5,
  /** Loose, the car scrubs at `scrub` units/s² down to looseFloor × the limit. */
  scrub: 22,
  looseFloor: 0.95,
  /** Seconds loose before the car slides up a lane. */
  slideSeconds: 0.3,
  /** Extra tire wear in the corners on the bottom lane, fading to none at the top (0.8 = ×1.8). */
  lowWear: 0.8,
  /** Extra tire wear while over the limit. */
  slideWear: 1,
  /** AI corner speed per star of rating away from 3 stars. */
  cornerPerStar: 0.006,
  /**
   * Worn-out tires grip less in the turns: below `tireCornerBelow`% life the
   * player's corner limit drops, down to `tireCorner` less at 0%.
   */
  tireCorner: 0.045,
  tireCornerBelow: 30,
} as const;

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
  /** Too fast in the top lane: the car hits the wall. Speed ×, wobble seconds, damage. */
  wallSpeed: 0.75,
  wallSpinSeconds: 0.6,
  wall: 12,
} as const;

/**
 * Starting grid (no qualifying): score = teamWeight × team + (1 - teamWeight) ×
 * stars, both scaled 0-1, plus spread × a random number from -0.5 to 0.5.
 */
export const GRID = {
  teamWeight: 0.45,
  spread: 0.35,
} as const;
