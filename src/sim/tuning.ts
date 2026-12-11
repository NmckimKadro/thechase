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
/** The AI's idea of "close enough to draft" when it picks a line to join. */
export const DRAFT_RANGE = 45;
/**
 * The draft fades with distance (Nolan, Dec 9, from a Draftmaster clip): full
 * strength up to `full` (center to center) behind the car ahead, nothing past
 * `reach`. Superspeedways reach further: full to about two lengths of air,
 * gone at about five. `on` is the strength the HUD and stats count as "in the
 * draft".
 */
export const DRAFT = {
  full: 30,
  reach: 55,
  superFull: 40,
  superReach: 80,
  on: 0.3,
} as const;
/** A lane change is blocked when a car in the target lane is in this window (door to door). */
export const SIDE_BEHIND = 7;
export const SIDE_AHEAD = 9;

export const COUNTDOWN_SECONDS = 3;
export const COUNTDOWN_SPEED = 40;
/** Grid layout: distance from the front row to the line, and between rows. */
export const GRID_FRONT_GAP = 130;
export const GRID_ROW_GAP = 18;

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
  minLapsLeft: 4,
  /**
   * The caution laps are skipped, not driven (Nolan, Dec 5): the restart is
   * this many line crossings on from where the leader was.
   */
  laps: 2,
  /** From the yellow to the green: time to read the callout, then the 3-2-1. */
  restartSeconds: 5,
  /** The outside car in each row sits this far back, so it stays a spot behind. */
  stagger: 0.5,
} as const;

export const PLAYER = {
  /** Gas held (`race.push`; the button was called Push before Phase 1): × BASE. */
  push: 1.06,
  /**
   * Brake held: slows toward 0.6 × BASE. It builds up (Nolan, Dec 8): for the
   * first `liftSeconds` it's only a lift at `liftDecel` units/s² (× `draftLift`
   * in the draft), then it ramps to `brakeDecel` over `rampSeconds`. A tap
   * scrubs a little speed, a hold brakes hard, and quick taps feather.
   */
  brake: 0.6,
  brakeDecel: 42,
  liftDecel: 12,
  liftSeconds: 0.15,
  rampSeconds: 0.2,
  draftLift: 0.5,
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
  /** Sliding up into a car: speed × for you and for them, and your wobble. */
  contactSpeed: 0.85,
  contactOtherSpeed: 0.95,
  contactSpinSeconds: 0.4,
} as const;

export const AI = {
  rookiePaceMin: 0.955,
  rookiePaceSpread: 0.04,
  proPaceMin: 0.986,
  proPaceSpread: 0.035,
  draft: 1.03,
  bumpedBoost: 1.03,
  bumpedSeconds: 0.4,
  moveOverAfterRookie: 0.6,
  moveOverAfterPro: 1.6,
  moveOverAfterLegend: 2.2,
  legendPaceMin: 1.002,
  legendPaceSpread: 0.035,
  /**
   * Equal cars (Nolan, Dec 10: "why don't the AI cars have the same speed as
   * me?"): AI cars get your full-gas speed times their own team's car, and
   * drive the same turn sum as you (`equalLimit` in race.ts). Difficulty sets
   * how sharp the drivers are, stars how cleanly each one drives:
   * - `swoop`: share of a full swoop (and of the straight groove) at 5 stars,
   *   `swoopPerStar` less for each star below (`Car.skill`);
   * - turn speed ×(1 − `trim` − `perStar` × stars below 5): `trim` sets a
   *   5-star driver against a clean swoop, `perStar` slows lesser drivers
   *   where a turn runs flat.
   */
  equal: {
    rookie: { swoop: 0.35, swoopPerStar: 0.12, trim: 0.07, perStar: 0.004 },
    pro: { swoop: 0.65, swoopPerStar: 0.15, trim: 0.012, perStar: 0.004 },
    legend: { swoop: 0.85, swoopPerStar: 0.08, trim: 0.005, perStar: 0.002 },
  } as Record<
    'rookie' | 'pro' | 'legend',
    { swoop: number; swoopPerStar: number; trim: number; perStar: number } | null
  >,
  /** Equal-car AI doesn't swoop with a slower car this close ahead in its lane (the bot's rule). */
  equalRoom: 40,
  /** Equal-car AI: turn speed from its own lane (as yours), and it prefers the track's main groove lane. */
  equalOwnLane: true as boolean,
  /** Legend: blockers and aggressive drivers block, more often. */
  legendBlockRate: 0.6,
  /** Legend: a car you hit holds a grudge this long: it won't move over and it blocks you. */
  grudgeSeconds: 25,
  grudgeBlockRate: 2,
  /** Superspeedways: pace differences under the top speed cap shrink to this share (everyone runs nearly flat out). */
  packSpread: 0,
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
 * Superspeedways (Nolan, Dec 9): changing lanes takes about 0.75 s, so moving
 * to another line is a commitment, and near top speed the car carries its
 * momentum: above `above` × BASE the draft and the push build speed at
 * `accel` and lose it at `drag` units/s² (instead of ACCEL), so a run takes a
 * second or two to build and pulling out of line costs you. Brakes and
 * contact still bite at once.
 */
export const SUPER = {
  laneChangeRate: 1.35,
  above: 0.9,
  accel: 5,
  drag: 4,
} as const;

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
  /** Loose, the car scrubs at `scrub` units/s² down to looseFloor × the limit. */
  scrub: 15,
  looseFloor: 0.95,
  /**
   * The brake back (Nolan, Dec 11): a car that goes loose scrubs a further
   * `overCost` × how far over the limit it went in (as a share of the
   * limit, up to `overMax`), so braking right beats overcooking it. Scaled
   * by how far the track's swoop falls short of a banked intermediate's
   * (`swoopReach`): all of it at none, about 80% on short tracks, 45% on flat
   * intermediates, nothing on banked ones.
   */
  overCost: 1,
  overMax: 0.15,
  /** A slide caught in time (CORNER_FEEL.catchWindow) only scrubs to this share of the limit. */
  catchFloor: 0.985,
  /** Braking within this many units of a turn (or in it) counts as braking for it (CORNER_FEEL.cornerGain). */
  capLook: 60,
  /** Only the last this-many units/s under the turn's limit come back slowly; below that, speed comes back at once. */
  capBand: 6,
  /** Seconds loose before the car slides up a lane. */
  slideSeconds: 0.45,
  /** AI corner speed per star of rating away from 3 stars. */
  cornerPerStar: 0.006,
} as const;

/**
 * How the corners feel at each difficulty (Nolan, Dec 8: a real skill gap on
 * Legend, so equal cars don't post the same laps).
 * - `cornerGain`: after braking for a turn, units/s² the car can gain back
 *   until the turn ends. Brake too early or too much and the speed only comes
 *   back slowly, so every brake point costs or saves time. Being held up by
 *   traffic doesn't count. Rookie (30, the full ACCEL) gets it all back at once.
 * - `margin`: units/s over the limit you can enter without going loose.
 * - `edgeBleed`: over the limit (inside the margin) the extra speed bleeds off
 *   at this rate instead of at once, so a car on the edge is quicker; 0 settles it at once.
 * - `catchWindow`: seconds after going loose that a stab of Brake catches the slide.
 */
export const CORNER_FEEL = {
  rookie: { cornerGain: 30, margin: 2.5, edgeBleed: 0, catchWindow: 0 },
  pro: { cornerGain: 1.6, margin: 2.5, edgeBleed: 0, catchWindow: 0.3 },
  legend: { cornerGain: 0.8, margin: 1.5, edgeBleed: 3, catchWindow: 0.2 },
} as const;

/**
 * Track grooves (Nolan, Dec 8): each track's fast lane through each turn, like
 * the real ones (`groove` in data/tracks.ts). On a grooved turn every lane
 * carries the bottom lane's net speed (its corner limit makes up for its
 * longer line) and the groove lane(s) `bonus` more of the corner limit; AI
 * cars settle in the first turn's groove.
 */
export const GROOVE = {
  bonus: 0.015,
  /** AI corner speed on a grooved turn above `bonus`, by difficulty (keeps the win-rate targets). */
  aiExtra: { rookie: 0, pro: 0.01, legend: 0.005 },
} as const;

/**
 * The swoop (Nolan, Dec 9: the brake shouldn't be needed, like Draftmasters;
 * run the wall down the straights and the bottom through the turns, like
 * Indianapolis). Off the superspeedways a car that changes lanes down as a
 * turn starts straightens the turn, so it carries more speed in: the arc
 * closes `reach` of the gap between its lane's corner limit and its flat-out
 * speed. A whole lane dropped inside the `sweet` window (seconds to the turn,
 * negative before it) gives the full arc; the window fades to nothing at
 * `from` and `to`. From `exitFrom` of the way through the turn the arc fades
 * unless the car drifts back up a lane (unwinding the wheel); over the limit
 * there it just pushes (scrubs at LINE.scrub), it never goes loose. Running
 * the top lane through a turn whose groove is the top (the wall) carries the
 * whole arc without a dive. Over the limit in the top lane the car scrubs
 * instead of hitting the wall.
 */
export const SWOOP = {
  window: {
    rookie: { from: -1.4, sweetFrom: -0.95, sweetTo: 0.15, to: 0.5 },
    pro: { from: -1.0, sweetFrom: -0.7, sweetTo: 0.05, to: 0.3 },
    legend: { from: -0.8, sweetFrom: -0.5, sweetTo: 0, to: 0.2 },
  },
  /** Share of the gap to flat out the arc closes, by track kind (short tracks still want a lift). */
  /**
   * Share of the gap to flat out the arc closes, by track kind. The brake
   * came back (Nolan, Dec 11): short tracks need a real brake, flat
   * intermediates (banking up to `flatBanking`) a lift or a tap, banked
   * intermediates stay a flat-out swoop (`swoopReach` in race.ts).
   * Was short 0.5, every intermediate 0.8.
   */
  reach: { short: 0.15, flat: 0.45, intermediate: 0.8, superspeedway: 0 },
  flatBanking: 14,
  exitFrom: 0.55,
  /** Lane rises from this far through a turn count as drifting up. */
  riseFrom: 0.4,
  /** The straightaway groove: speed × (1 + this) in that lane. */
  straightBonus: 0.012,
  /**
   * AI cars don't swoop lane by lane (they'd hop lanes all race); they get
   * this share of a full dive's arc in any lane, in limit and pace, by track
   * kind and difficulty (sets the win-rate targets). They don't get the
   * straight bonus. Since equal cars (AI.equal) only a race saved before
   * them uses this; equal-car AI drives `equalLimit`.
   */
  aiArc: {
    short: { rookie: 0.4, pro: 0.25, legend: 0.2 },
    intermediate: { rookie: 0.4, pro: 0.18, legend: 0.3 },
    superspeedway: { rookie: 0, pro: 0, legend: 0 },
  },
} as const;

/**
 * Contact and damage. Damage (0-100) only hurts the player's aero: top speed
 * drops by up to `aero` at 100. Rookie damage is cosmetic; Legend damage can
 * end your race. Everything is repaired after the race.
 */
/**
 * Bump drafting on superspeedways (Nolan, Dec 5): cars nose to tail push the
 * car ahead, and a line pushes its front car harder the longer it is, so a
 * line beats a lone car and the lead is hard to hold without help.
 */
export const PUSH = {
  /** A car pushes the one ahead when its nose is this close to that car's bumper. */
  range: 4,
  /** Speed added to a line's cars (× BASE) by how many cars push from behind: 0, 1, 2, 3, 4 or more. */
  line: [0, 0.02, 0.034, 0.044, 0.05],
  /** The AI pulls out only with at least this many cars pushing it (one is enough to go after the leader). */
  pullOutLine: 2,
  leaderPullOutLine: 1,
  /** Chance per second that the second car in a line, with cars pushing it, pulls out to pass and takes the line with it. */
  pullOutRate: 0.25,
  /** The same for the car right behind the leader: it doesn't push the leader for long. */
  leaderPullOutRate: 1,
  /** Cars this far behind the bumper (beyond touching) count as part of the line and follow it out. */
  followGap: 14,
  /** How many cars behind follow it out. */
  followers: 4,
  /** Side draft: a car whose rear quarter has a car alongside in the next lane loses this much speed. */
  sideDraft: 0.01,
  /** Superspeedways: share of LINE.shortcut the bottom lane keeps (banking makes the lanes nearly equal). */
  laneShortcut: 0.3,
  /** Chance per second that a car catching a lone leader moves over to join the line passing it. */
  joinRate: 1.5,
  /** Each line's pace surges and ebbs by up to this much (× BASE), about every 2π / surgeRate seconds. */
  surge: 0.025,
  surgeRate: 0.12,
  /** Full surge with this many cars or more; smaller fields surge in proportion. */
  surgeField: 40,
  /** Chance per second that an AI leader moves in front of a line it has cleared by `clearBy` (beyond touching). */
  takeLineRate: 2,
  clearBy: 2,
  /** Seconds a line that pulled out stays together before its cars choose again. */
  stayTogether: 10,
} as const;

export const DAMAGE = {
  rookie: { scale: 1, aero: 0, canEndRace: false },
  pro: { scale: 0.7, aero: 0.06, canEndRace: false },
  legend: { scale: 1, aero: 0.09, canEndRace: true },
  /**
   * Changing lanes into a car (Pro and up) rubs doors (Nolan, Dec 9: a little
   * contact shouldn't be brutal): you stay in your lane, both cars scrub a
   * little speed, and you take a little damage. No wobble.
   */
  side: 4,
  /** Sliding up a lane into a car (loose in a corner): a real hit, with a wobble. */
  slide: 8,
  rubSpeed: 0.96,
  rubOtherSpeed: 0.98,
  /**
   * Closing speed (units/s) above which contact from behind is a hard bump:
   * both cars scrub some speed and you take `bumpBase` + `bumpPerSpeed` per
   * unit over this, but nobody spins.
   */
  bumpSpeed: 20,
  bumpBase: 2,
  bumpPerSpeed: 0.3,
  bumpHitSpeed: 0.95,
  bumpHitterSpeed: 0.97,
  /** Closing speed above which it's a dump: the car ahead spins (Pro and up). */
  dumpSpeed: 35,
  dumpBase: 6,
  dumpPerSpeed: 0.8,
  dumpSpinSeconds: 0.9,
  dumpHitSpeed: 0.8,
  dumpHitterSpeed: 0.9,
} as const;

/**
 * Starting grid (no qualifying): score = teamWeight × team + (1 - teamWeight) ×
 * stars, both scaled 0-1, plus spread × a random number from -0.5 to 0.5.
 */
export const GRID = {
  teamWeight: 0.45,
  spread: 0.35,
} as const;

/**
 * Car setup (Nolan, Dec 9): five steps from More low (-2) to More high (+2),
 * picked before the race. Each step makes the lanes on its side quicker
 * through the turns and, with a weak crew chief, the far lanes slower. A
 * 5-star chief gets the whole `gain` and costs nothing; a half-star chief gets
 * `weakGain` of it and loses up to `loss` a step in the lanes on the far side
 * (all the way low can make a top groove undriveable). Quality runs 0 (half a
 * star) to 1 (5 stars). None on superspeedways: there's no groove to set up for.
 */
export const SETUP = {
  /** Most steps either way. */
  steps: 2,
  /** Turn speed × per step in the lane at the setup's edge, 5-star chief. */
  gain: 0.006,
  /** Share of `gain` a half-star chief gets. */
  weakGain: 0.5,
  /** Turn speed lost per step at the far edge, half-star chief (none at 5 stars). */
  loss: 0.02,
  /**
   * AI setups by starting spot: the front `front` share of the grid sets up
   * a step toward the groove, the back `back` share splits a step either way
   * (to run their own lane), the rest are balanced.
   */
  aiFront: 1 / 3,
  aiBack: 1 / 3,
  /** An AI car's chief quality: its stars' quality (`chiefQuality`) × this. */
  aiQuality: 0.5,
} as const;
