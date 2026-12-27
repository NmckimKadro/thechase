/**
 * Balance numbers for the chase-view race (mirrored in docs/TUNING.md).
 * Distances are meters on the game's shrunken tracks, speeds meters a second.
 */
import type { Difficulty, DriverStyle } from '../sim';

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
  /**
   * Progressive banking: grip added from the bottom of the track to the wall, as a share of
   * (the width / the tightest radius). It pays for the longer way round up there, so a lap in
   * a high lane takes about what a lap at the bottom does.
   */
  high: number;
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
    draft: 0.07,
    push: 0,
    pack: false,
    cornerK: 0.97,
    banking: 13,
    straightBank: 4,
    lap: [480, 920],
    lapPace: 0.73,
    high: 2,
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
    draft: 0.1,
    push: 0.01,
    pack: false,
    cornerK: 0.99,
    banking: 18,
    straightBank: 5,
    lap: [820, 1760],
    lapPace: 0.9,
    high: 3.4,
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
    draft: 0.17,
    push: 0.05,
    pack: true,
    cornerK: 1,
    banking: 27,
    straightBank: 9,
    lap: [1500, 1950],
    lapPace: 0.99,
    high: 0,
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
    draft: 0.08,
    push: 0,
    pack: false,
    cornerK: 0.98,
    banking: 0,
    straightBank: 0,
    lap: [1200, 2400],
    lapPace: 1,
    high: 0,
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
  /**
   * Hills (Nolan, Dec 16): road courses rise and fall with the real ground
   * (src/data/elevation.ts, hills.ts). `scale` stretches the real grades as
   * drawn (1 is true to life: a chase camera flattens hills, so they're drawn
   * steeper); the car feels `feel` of that. `gravity` (m/s²) pulls a car back up
   * a climb and on down a hill; over a crest the tires go light and in a dip
   * they bite harder, by speed² times the bend over `gravity`, kept between
   * `loadMin` and `loadMax`.
   */
  hills: { scale: 1.75, feel: 0.7, gravity: 9.8, loadMin: 0.55, loadMax: 1.3 },
  /** The road course driver (line.ts, `driveRoad`). */
  road: {
    /** The racing line stays this far inside the track's edge. */
    edge: 1.7,
    /** Braking the line plans on, m/s², and what a car diving inside brakes at. */
    planBrake: 8,
    diveBrake: 9.5,
    /** Corner speed lost per meter off the line. */
    offLine: 0.04,
    /** A pass starts within this room of the car ahead, with the next slow corner this far off. */
    passRoom: 12,
    passFrom: [70, 420] as [number, number],
    /** The chance each tick a driver of full boldness takes the chance: a run, and a late lunge. */
    passRate: 0.015,
    lungeRate: 0.004,
    /** Drivers bolder than this defend the inside, moving this far off the line. */
    defendBold: 0.75,
    defendMove: 2,
    /** A real lap over the line's own sum (pedal lag, scrub), for race lengths. */
    lapOver: 1.03,
    /** A car drifting toward the grass lifts, but only when it is this far off the line. */
    breathe: 1.2,
  },
  /**
   * A wall groove (Homestead, Darlington, Vegas, Chicagoland, Bristol: every turn's groove the
   * top lane): the bottom of the turns is slick (`grip` × the track's, `shortGrip` on a short track), the grip `high` adds is
   * saved for the top (spread by the square of the way up, so the middle keeps about its grip)
   * and comes to `gain` more at the wall (`shortGain` on a short track, where you still brake); the line stays within `band` of the wall. Flat out
   * the wall is the quick lane there, the way it is at the real tracks (Nolan, Dec 16).
   */
  wall: { grip: 0.8, shortGrip: 0.92, gain: 1.1, shortGain: 0.6, pow: 2, band: 1.2 },
  /** Ovals that aren't pack tracks: the AI drives the least-bending line too (line.ts). */
  oval: {
    line: true,
    /** The line stays this far off the wall side of the AI's usual limit. */
    edge: 0.6,
    planBrake: 7.5,
    /** Corner speed lost per meter off the line. */
    offLine: 0.01,
    /** A real lap over the line's own sum, for race lengths (the banking's grip makes up the pedal lag). */
    lapOver: 1,
  },
  /**
   * Car setup (ovals that aren't pack tracks): -2 built for the bottom to 2 built for the wall.
   * `gain` is the grip added at the edge of the track on the setup's side at full tilt with a
   * perfect crew chief (half of it with the worst); `loss` is what the worst chief costs on the
   * far side on top of half the gain. AI cars: their chief's quality, and the lane they run:
   * `lane` out from the line, `lanePerStep` more per step, a seeded `laneSpread`, at most `laneMax`.
   */
  setup: {
    gain: 0.03,
    loss: 0.04,
    aiQuality: 0.6,
    lane: 1.3,
    lanePerStep: 0.55,
    laneSpread: 0.4,
    laneMax: 2.6,
  },
  /**
   * Tight or loose (Legend career, career/balance.ts; Nolan, Dec 18): a car's setup misses the
   * ideal by `balance` rounds (+ loose, - tight). `reach` rounds off is the worst car: it loses
   * `grip` of its grip and `speed` of its top speed, by (miss / reach)^2. Your car also feels it:
   * each round tight takes `tight` off how hard it turns in the turns (it pushes up), each round
   * loose takes `loose` off the rear's bite on the gas from the middle of a turn out (it steps out).
   */
  balance: { reach: 8, grip: 0.12, speed: 0.03, tight: 0.06, loose: 0.015 },
  /**
   * Driving styles: how bold (passes, lunges, defending), the gap left to the car ahead (x),
   * how late they brake (x the planned braking) and how much their corner skill moves lap to lap.
   */
  styles: {
    clean: { bold: [0.35, 0.6], room: 1.2, late: 1, wobble: 0.003 },
    aggressive: { bold: [0.8, 1], room: 0.7, late: 1.07, wobble: 0.006 },
    blocker: { bold: [0.7, 0.9], room: 1, late: 1, wobble: 0.004 },
    rookie: { bold: [0.3, 0.6], room: 1.3, late: 0.92, wobble: 0.012 },
  } satisfies Record<
    DriverStyle,
    { bold: [number, number]; room: number; late: number; wobble: number }
  >,
  /** Seconds an AI car follows the same car closely before it pulls out to pass anyway (Dec 16: trains). */
  stuck: 1.5,
  /** An AI car this close beside a car whose nose is ahead (m, center to center) lifts and drops in behind. */
  leanGap: 2.15,
  /** How far a blocker moves over on a car coming up behind. */
  blockMove: 1.2,
  /**
   * Racing for position on the ovals that aren't pack tracks (Nolan, Dec 18: "the AI should be more
   * aggressive for position. They should fight more for position than for the line"). Following a
   * car into a turn, an AI driver drops back to `hang` m of room (out of its dirty air) and gets a
   * run off the turn in the draft; with the next turn at least `straight` m off it pulls out once it
   * is within `reach` m and closing at `closing` m/s, or whenever it would have to lift for the car
   * ahead and the side is free (`lift`: the chance a second, times its boldness). A pass gets `time`
   * s and is given up only when it has lost `lose` m on the car after `give` s; off the line while
   * passing costs `offLine` of what it costs otherwise, and a car alongside holds its ground.
   */
  fight: {
    hang: 6,
    hangFrom: 70,
    straight: 60,
    reach: 3,
    closing: 0.4,
    lunge: 2,
    lungeClosing: 1.2,
    lift: 6,
    time: 5,
    give: 2.6,
    lose: 2,
    offLine: 0.35,
  },
  /**
   * The first lap (Nolan, Dec 26: his races were decided there, 7 spots gained on lap 1 and 2 over
   * the rest). On ovals that aren't pack tracks, for `start` laps after the green and `restart` after
   * a restart, fading over `fade`: AI cars don't hang back into the turns, and sit `bumper` m off the
   * car ahead by matching its speed, closing `follow` m/s for each meter of room, where jabs at the
   * brakes stacked up the cars behind (Dec 27). They take a gap within `look` m about `dive` times a
   * second (x 0.5 + boldness), look for one `close` nearer the car ahead, lose less off the line, and
   * hold their ground door to door; drivers bolder than `coverBold` cover the side a car behind is
   * coming on. And while the field is bunched up `laneEven` of a higher lane's longer way round the
   * turns is made up in top speed, for every car, as on the pack tracks: side by side at full gas
   * the bottom lane gained about 9 m a turn for free.
   *
   * `tracks` (Dec 27, one by one): `rows` is how firmly the field holds the two rows it took the
   * green in, where both used to file up to the wall and leave the inside empty: the inside row at
   * `rowAt` of the half width, or its own line if that's lower, the outside row `rowGap` m up from
   * it. `look` replaces the one above where dives stacked up the cars behind.
   */
  firstLap: {
    start: 0.8,
    restart: 0.5,
    fade: 0.4,
    close: 0.5,
    bumper: 0.2,
    follow: 1,
    look: 4,
    dive: 3,
    coverBold: 0.6,
    laneEven: 0.9,
    rowAt: -0.35,
    rowGap: 2.7,
    tracks: {
      'lone-pine': { rows: 1 },
      'queen-city': { rows: 1 },
      'south-beach': { rows: 1 },
      'harbor-lights': { rows: 1 },
      'first-state': { rows: 1 },
      'neon-valley': { rows: 1 },
      palmetto: { rows: 0.85 },
      'tri-peaks': { rows: 1 },
      crossroads: { rows: 1, look: 2 },
      'granite-falls': { look: 2 },
    } as Record<string, { rows?: number; look?: number }>,
  },
  /**
   * Pressure (Nolan, Dec 26: stay on someone's bumper and he may miss a corner or spin), everywhere
   * but the pack tracks. A car within `near` m of the bumper and `wideOf` m across counts; after
   * `from` seconds of it an AI driver may miss the next corner, up to `chance` a turn at `full`
   * seconds (two turns a lap; shared out over more, and x `road` on a road course), x how shaky he
   * is: `perStar` less for each star over 3, and by style. It eases `ease` times as fast when the car
   * drops back. A mistake runs him `wide` m off his line and `cost` slower for `time` seconds; `spin`
   * of them are spins, which bring out the caution (fewer in a field over 24 cars), but nobody cracks
   * in the first `calm` seconds of green.
   */
  pressure: {
    near: 5,
    wideOf: 2.6,
    from: 3,
    full: 10,
    ease: 1,
    chance: 0.2,
    road: 0.4,
    perStar: 0.25,
    styles: { clean: 0.8, aggressive: 1.1, blocker: 0.9, rookie: 1.7 } satisfies Record<
      DriverStyle,
      number
    >,
    wide: 3.5,
    cost: 0.07,
    time: 1.6,
    spin: 0.1,
    calm: 12,
  },
  carLength: 5,
  /** The rolling start and restarts: seconds to green, and the pace speed as a share of top speed. */
  countdown: 3,
  paceSpeed: 0.55,
  /** Where the leader is when the green drops: this many m short of the start/finish line (Nolan, Dec 18: restarts went green past it). */
  greenShort: 15,
  /** Full brake, m/s². */
  brake: 11,
  /** How far past the tires' limit the wheel can ask: by hand, and the AI. */
  overHands: 1.1,
  overAi: 1.1,
  /** Extra turn-in from the brake. */
  brakeTurn: 0.3,
  /** Speed a slide scrubs, and how much more past a small one. */
  scrub: 0.45,
  slideScrub: 9,
  /** A slide you made is held at about this angle (radians) rather than spinning. */
  slideHold: 0.2,
  /**
   * Your slide is only caught off the gas (Dec 16, the playtest critic: overdriving cost nothing):
   * flat out past the limit the catch is this much weaker, so the slide grows and the car spins.
   */
  slideGas: 0.8,
  /**
   * The draft (Nolan, Dec 18: a leader should have to work to stay there, and a tow should carry
   * after you pull out instead of the car dropping straight back to its own top speed): it reaches
   * `draftReach` m behind a car off the pack tracks (55 on them), and when you leave it the tow
   * fades at `draftFade` a second; above the engine's own top speed the extra speed bleeds off at
   * `carry` of the rate the air alone would take it (1 is the old car: gone in about a second).
   */
  draftReach: 40,
  draftFade: 1,
  carry: 0.4,
  /** Grip lost in dirty air, and per point of damage; top speed lost per point of damage. */
  dirtyAir: 0.05,
  damageGrip: 0.0012,
  damageSpeed: 0.0012,
  /**
   * How much damage slows your car by difficulty (Nolan's logs, Dec 14: Rookie races at The Handle ended
   * at 60 to 100 damage in four laps): Rookie damage is only for show, Pro's costs less, Legend's in full.
   */
  hurt: { rookie: 0, pro: 0.6, legend: 1 } satisfies Record<Difficulty, number>,
  /** Contact: knocks under this don't turn a car; over `bigHit` they can spin one. */
  knockFrom: 0.9,
  bigHit: 2.4,
  /** Only a hit this hard does damage (more room in the pack). */
  hardHit: 3.5,
  hardHitPack: 4.5,
  /**
   * The wall: damage starts at this speed (m/s) into it; a hit costs `wallCut` of the speed per
   * m/s it came in at (at most `wallCutMax`), once; riding along it rubs off `wallDrag` of the speed a second
   * (Dec 16, the playtest critic: it was 0.972 a tick, 82% a second, and pinned the car).
   */
  wallHard: 2.5,
  wallCut: 0.06,
  wallCutMax: 0.45,
  wallDrag: 0.12,
  spinDamage: 8,
  /** Legend: this much damage ends your race (the design's promise; Dec 16, the playtest critic). */
  outAt: 80,
  /** Cautions: seconds the spin is shown, and a car gets loose alone about this often (seconds). */
  cautionShow: 2.6,
  looseEvery: 230,
  /** Restart gains are counted this long after the green. */
  restartWindow: 10,
  /** AI drivers: a 3-star's corner skill and top speed by difficulty, and what a star adds. */
  ai: {
    rookie: { skill: 0.935, pace: 0.985 },
    pro: { skill: 0.98, pace: 0.995 },
    legend: { skill: 1.01, pace: 1 },
  } satisfies Record<Difficulty, { skill: number; pace: number }>,
  /**
   * Grip by the series' power (ovals that aren't pack tracks): grip x power^this. 2 would make every
   * series slow for a turn by the Premier car's share; less leaves the slower cars a little easier.
   * Mid-size ovals need nearly all of it, or the slower cars never lift there.
   */
  powerGrip: { short: 1, speedway: 1.6 },
  /**
   * Bump drafting on pack tracks (Nolan, Dec 11): an AI car lines up square on the bumper ahead from
   * `tuck` m back and stays in the gas, lifting only when it is closing faster than `arrive` m/s with
   * less than `arriveRoom` s of room; on a run of `run` m/s (`runPushed` with a pusher on its own bumper)
   * it pulls out to pass about `pull` times a second, or at once round a car under `slow` of top speed;
   * a car with no bumper ahead looks up to `seek` m ahead and `seekWide` m across for a free one, and one
   * door to door with nothing to draft and no pusher lifts to drop in behind;
   * cars count as alongside (don't turn in) only when they overlap by `overlap` m, and a car within
   * `locked` m of the bumper ahead is pushing, not passing;
   * the second car in a line, with a pusher behind it, pulls out on the leader about `breakaway` times a
   * second and its line goes with it;
   * the draft reaches `wake` m to each side (2.2 elsewhere), so a car pulling out keeps some tow;
   * a nose to tail touch slower than `softHit` m/s doesn't bounce the cars apart, turn them or count as contact.
   */
  pack: {
    tuck: 22,
    arrive: 1,
    arriveRoom: 1.4,
    run: 0.4,
    runPushed: 1.4,
    pull: 0.25,
    slow: 0.93,
    softHit: 3,
    seek: 60,
    seekWide: 7,
    overlap: 0.4,
    locked: 1.8,
    breakaway: 0.25,
    wake: 4.5,
    /**
     * In the turns a car's top speed rises by this share of how much longer its way round is than
     * the bottom lane's (Nolan, Dec 18), so every lane laps about the same. Over 1 makes up for
     * the time it takes to get up to the turn's speed.
     */
    laneEven: 0.9,
    /**
     * Going for the win (Nolan, Dec 18): a car that hasn't gained a spot in `content` s looks for a
     * run `restless` times more often (pulling out of line, or taking its line out with it), and in
     * the last `lateLaps` laps every car `late` times more.
     */
    content: 10,
    restless: 1,
    lateLaps: 2,
    late: 2,
    /**
     * Your steering on a pack track (Nolan, Dec 16: too twitchy to hold a draft at 200 mph):
     * the car follows the banking on its own, and the slider sets how far the nose points
     * across the track, full lock `steerAngle` radians, reached at `steerGain` per second
     * (0 gives the old steering, as on other tracks; tools/chase-probe/hands compares them).
     */
    steerAngle: 0.11,
    steerGain: 3,
    /** Centered, how hard the car eases back to the lane it holds (radians per meter off). */
    steerKeep: 0.02,
  },
  skillPerStar: 0.009,
  /** No AI driver carries more than this: past it the car slides and loses time. */
  skillCap: 1.03,
  pacePerStar: 0.002,
};
