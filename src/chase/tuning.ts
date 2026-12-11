/**
 * Balance numbers for the chase-view race (mirrored in docs/TUNING.md).
 * Distances are meters on the game's shrunken tracks, speeds meters a second.
 */
import type { Difficulty } from '../sim';

/** One kind of track: its shape before it's sized to the real lap, and how the cars run on it. */
export interface Template {
  /** Straight length and turn radius at the centerline. */
  L: number;
  R: number;
  /** Racing surface width, and the flat apron inside it. */
  W: number;
  apron: number;
  /** Top speed alone, and the engine's pull from a standstill. */
  vmax: number;
  a0: number;
  /** Cornering grip (m/s²) at the template's size and banking. */
  grip: number;
  /** How much the draft, and a push from the car behind, thin the air. */
  draft: number;
  push: number;
  /** Superspeedways: flat out, lanes instead of a line. */
  pack: boolean;
  /** The share of the tires' limit a perfect AI lap uses (calibrated with a lone car). */
  cornerK: number;
  /** Banking this grip was set at, and the straights' banking. */
  banking: number;
  straightBank: number;
  /** Shortest and longest lap this kind is sized to. */
  lap: [number, number];
  /** A green lap's average speed as a share of top speed (for race lengths). */
  lapPace: number;
}

export const TEMPLATES: Record<'short' | 'speedway' | 'super' | 'road', Template> = {
  // Brake for every turn.
  short: {
    L: 120,
    R: 42,
    W: 15,
    apron: 3,
    vmax: 40,
    a0: 7.5,
    grip: 16,
    draft: 0.05,
    push: 0,
    pack: false,
    cornerK: 0.94,
    banking: 13,
    straightBank: 4,
    lap: [480, 760],
    lapPace: 0.73,
  },
  // Lift and roll through.
  speedway: {
    L: 330,
    R: 80,
    W: 17,
    apron: 4,
    vmax: 52,
    a0: 6,
    grip: 25,
    draft: 0.07,
    push: 0.01,
    pack: false,
    cornerK: 0.99,
    banking: 18,
    straightBank: 5,
    lap: [820, 1500],
    lapPace: 0.9,
  },
  // Flat out: the draft and the push decide it.
  super: {
    L: 520,
    R: 135,
    W: 18,
    apron: 5,
    vmax: 56,
    a0: 4,
    grip: 34,
    draft: 0.15,
    push: 0.05,
    pack: true,
    cornerK: 1,
    banking: 27,
    straightBank: 9,
    lap: [1500, 1950],
    lapPace: 0.99,
  },
  // Road courses: flat turns both ways, hard braking, grass either side. L and R aren't used.
  road: {
    L: 300,
    R: 30,
    W: 14,
    apron: 0,
    vmax: 50,
    a0: 7,
    grip: 19,
    draft: 0.06,
    push: 0,
    pack: false,
    cornerK: 0.92,
    banking: 0,
    straightBank: 0,
    lap: [1200, 2400],
    lapPace: 1,
  },
};

export const CHASE = {
  /** Lap length from the real track's miles. */
  lapBase: 300,
  lapPerMile: 580,
  /** Grip gained per degree of banking over the template's. */
  gripPerDegree: 0.012,
  /** No track has less than this share of its kind's grip. */
  gripFloor: 0.85,
  gripCeil: 1.4,
  /** Road courses: grass this wide on both sides before the barrier. */
  runoff: 7,
  carLength: 5,
  /** The rolling start and restarts: seconds to green, and the pace speed as a share of top speed. */
  countdown: 3,
  paceSpeed: 0.55,
  /** Full brake, m/s². */
  brake: 11,
  /** How far past the tires' limit the wheel can ask: by hand, and the AI. */
  overHands: 1.3,
  overAi: 1.1,
  /** Extra turn-in from the brake. */
  brakeTurn: 0.3,
  /** Speed a slide scrubs, and how much more past a small one. */
  scrub: 0.45,
  slideScrub: 9,
  /** A slide you made is held at about this angle (radians) rather than spinning. */
  slideHold: 0.2,
  /** Grip lost in dirty air, and per point of damage; top speed lost per point of damage. */
  dirtyAir: 0.05,
  damageGrip: 0.0006,
  damageSpeed: 0.0012,
  /** Contact: knocks under this don't turn a car; over `bigHit` they can spin one. */
  knockFrom: 0.9,
  bigHit: 2.4,
  /** Only a hit this hard does damage (more room in the pack). */
  hardHit: 3.5,
  hardHitPack: 4.5,
  /** The wall: damage starts at this speed into it; the drag while riding it. */
  wallHard: 3.5,
  wallDrag: 0.972,
  spinDamage: 8,
  /** Cautions: seconds the spin is shown, and a car gets loose alone about this often (seconds). */
  cautionShow: 2.6,
  looseEvery: 230,
  /** Restart gains are counted this long after the green. */
  restartWindow: 10,
  /** AI drivers: a 3-star's corner skill and top speed by difficulty, and what a star adds. */
  ai: {
    rookie: { skill: 0.915, pace: 0.985 },
    pro: { skill: 0.945, pace: 0.995 },
    legend: { skill: 0.965, pace: 1 },
  } satisfies Record<Difficulty, { skill: number; pace: number }>,
  skillPerStar: 0.012,
  pacePerStar: 0.002,
};
