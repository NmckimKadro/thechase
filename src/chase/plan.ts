/**
 * From a race plan to the race and back: `runFor` turns a `RaceConfig` (the
 * grid the career or the menus built) into what the race screen runs,
 * `setupFor` turns that into the race's own setup, `resultOf` turns a finished
 * race into a `RaceResult` for the results, the career and Skill, and
 * `runRace` runs a whole race with no hands (the test driver in your car) for
 * tests and tools. Pure and seeded, like sim.ts.
 */
import {
  emptyStats,
  type Difficulty,
  type DriverStyle,
  type RaceConfig,
  type RaceResult,
} from '../sim';
import type { Track } from '../sim/track';
import {
  aiEntry,
  chaseTrack,
  createChaseRace,
  stepChase,
  type ChaseRace,
  type ChaseSetup,
} from './sim';
import { CHASE } from './tuning';
import { fieldFor } from '../data/roster';

/** One AI car as the race screen gets it. */
export interface RunEntry {
  num: string;
  stars: number;
  /** Top speed from the team's car over a stock car. */
  car: number;
  grip?: number;
  style?: DriverStyle;
  balance?: number;
}

/** A race for the screen: the track, the grid and your car. */
export interface ChaseRun {
  track: Track;
  seed: number;
  laps: number;
  playerSlot: number;
  level: Difficulty;
  /** The AI cars in grid order (your car's slot is skipped). */
  entries: RunEntry[];
  playerNum: string;
  /** Your car: top speed, grip, how easily it damages. */
  car?: { speed: number; grip: number; damage: number };
  /** Your car's setup: step (-2 low to 2 high) and the crew chief's quality. */
  setup?: { step: number; quality: number };
  /**
   * Tight or loose (Legend career): your setting, the rounds it misses the
   * ideal by (+ loose, - tight) and how sharp the crew's radio read is.
   */
  balance?: { setting: number; miss: number; read: 0 | 1 | 2 };
  /** The series' car: lower series are slower. */
  power: number;
  cautions: boolean;
  /** The test driver takes your car (checks without hands). */
  bot?: boolean;
}

/** The test driver's corner skill when it drives your car (a little under the limit). */
export const TEST_DRIVER_SKILL = 0.985;

/**
 * The race for a plan. `heated` are rivals who fired back in the press (a
 * little faster); rivals race you hard (aggressive).
 */
export function runFor(
  config: RaceConfig,
  opts: { playerNum: string; heated?: readonly string[]; heat?: number } = { playerNum: '88' },
): ChaseRun {
  const rivals = new Set(config.rivals ?? []);
  const heated = new Set(opts.heated ?? []);
  return {
    track: config.track,
    seed: config.seed,
    laps: config.laps,
    playerSlot: config.playerSlot,
    level: config.difficulty,
    cautions: config.difficulty !== 'rookie',
    entries: config.aiNumbers.map((num, i) => {
      const t = config.aiTraits[i];
      return {
        num,
        stars: (t?.rating ?? 3) + (heated.has(num) ? (opts.heat ?? 0) : 0),
        car: t?.car ?? 0,
        ...(t?.grip !== undefined ? { grip: t.grip } : {}),
        ...(rivals.has(num) ? { style: 'aggressive' as const } : t ? { style: t.style } : {}),
        ...(t?.balance !== undefined ? { balance: t.balance } : {}),
      };
    }),
    playerNum: opts.playerNum,
    ...(config.car
      ? { car: { speed: config.car.speed, grip: config.car.grip, damage: config.car.damage } }
      : {}),
    ...(config.setup ? { setup: config.setup } : {}),
    ...(config.balance ? { balance: config.balance } : {}),
    power: config.track.power ?? 1,
  };
}

/** The race's own setup for a run: every car on the grid, yours at its slot. */
export function setupFor(run: ChaseRun, skill = TEST_DRIVER_SKILL): ChaseSetup {
  const t = chaseTrack(run.track, run.power);
  const entries = run.entries.map((e) => ({
    ...aiEntry(e.num, e.stars, e.car, run.level),
    ...(e.style ? { style: e.style } : {}),
    ...(e.balance !== undefined ? { balance: e.balance } : {}),
    ...(e.grip !== undefined ? { grip: e.grip } : {}),
  }));
  entries.splice(run.playerSlot, 0, {
    num: run.playerNum,
    skill,
    pace: 1,
    ...(run.balance ? { balance: run.balance.miss } : {}),
  });
  return {
    track: t,
    seed: run.seed,
    laps: run.laps,
    entries,
    playerSlot: run.playerSlot,
    cautions: run.cautions,
    ...(run.level === 'legend' && !run.bot ? { outAt: CHASE.outAt } : {}),
    hurt: CHASE.hurt[run.level],
    ...(run.car ? { car: run.car } : {}),
    ...(run.setup ? { setup: run.setup } : {}),
  };
}

/** A finished race as a result. Out on damage, you're classified last. */
export function resultOf(cr: ChaseRace, config: RaceConfig): RaceResult {
  const order = cr.out ? [...cr.order.filter((c) => c !== cr.player), cr.player] : cr.order;
  const nums = (idx: readonly number[]) =>
    idx.map((i) => cr.cars[i]?.num ?? '').filter((n) => n !== '');
  const st = cr.stats;
  return {
    config,
    order: order.map((c) => c.num),
    playerNumber: cr.player.num,
    position: order.indexOf(cr.player) + 1,
    out: cr.out,
    laps: cr.laps,
    damage: cr.player.damage,
    seconds: cr.time,
    stats: {
      passes: st.passes,
      lapsLed: st.lapsLed,
      leaders: nums(st.leaders),
      contacts: st.contacts,
      hits: nums(st.hits),
      wrecked: nums(st.wrecked),
      draftSeconds: st.draftSeconds,
      bestLap: st.bestLap,
      lastLap: st.lastLap,
      fieldBest: st.fieldBest,
      cautions: st.cautions,
      restartGains: st.restartGains,
    },
  };
}

/** The longest a race may run with no hands, in seconds (a safety stop). */
const MAX_SECONDS = 3600;

/**
 * A whole race with the test driver in your car (`skill`, the share of the
 * limit it carries through the turns), for tests and tools. Same plan, same
 * race.
 */
export function runRace(
  config: RaceConfig,
  opts: { playerNum?: string; skill?: number; laps?: number } = {},
): { result: RaceResult; race: ChaseRace } {
  const run = runFor(opts.laps ? { ...config, laps: opts.laps } : config, {
    playerNum: opts.playerNum ?? '88',
  });
  const race = createChaseRace(setupFor(run, opts.skill));
  while (!race.over && race.time < MAX_SECONDS) {
    stepChase(race, null);
    race.events.length = 0;
  }
  return { result: resultOf(race, config), race };
}

/**
 * A result with you in `position` and the field in grid order around you, for
 * layout checks and tests that need a finished race without running one.
 */
export function resultAt(
  config: RaceConfig,
  position: number,
  opts: { playerNum?: string; out?: boolean; stats?: Partial<RaceResult['stats']> } = {},
): RaceResult {
  const me = opts.playerNum ?? '88';
  const order = [...config.aiNumbers];
  // Out on damage, you're classified last.
  const pos = opts.out
    ? order.length + 1
    : Math.max(1, Math.min(order.length + 1, Math.round(position)));
  order.splice(pos - 1, 0, me);
  return {
    config,
    order,
    playerNumber: me,
    position: pos,
    out: !!opts.out,
    laps: config.laps,
    damage: opts.out ? 100 : 0,
    seconds: config.laps * 25,
    stats: { ...emptyStats(), ...opts.stats },
  };
}

/**
 * A plain race plan for tests and tools: the first drivers of the roster at
 * their own stars and styles, each car `car` pace over a stock car (0).
 */
export function fieldConfig(o: {
  seed: number;
  difficulty: Difficulty;
  fieldSize: number;
  laps: number;
  playerSlot: number;
  track: Track;
  car?: number;
}): RaceConfig {
  const ai = fieldFor(o.fieldSize);
  return {
    seed: o.seed,
    difficulty: o.difficulty,
    laps: o.laps,
    track: o.track,
    playerSlot: Math.min(o.playerSlot, ai.length),
    aiNumbers: ai.map((d) => d.number),
    aiTraits: ai.map((d) => ({ rating: d.rating, style: d.style, car: o.car ?? 0 })),
  };
}
