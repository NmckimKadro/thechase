/**
 * Fans, rep and rivals. Wins and clean racing grow your fans, and a run of
 * top 10s grows them faster (a hot streak); a run of wrecks drives them off.
 * Wrecking people costs rep and makes rivals: drivers who race you harder and
 * won't give you room (the sim's `rivals` config) for a few races.
 */
import { playerCar, position, type RaceState } from '../sim';

export interface Rival {
  num: string;
  /** Races left before it blows over. */
  races: number;
  /** Fired back at you in the press: races you harder (an aggressive driver, a little faster). */
  heated?: boolean;
}

export interface FanState {
  fans: number;
  /** Reputation, 0 (dirty) to 100 (clean). */
  rep: number;
  rivals: Rival[];
  /**
   * Momentum (Nolan, 2026-12-09: it moves the fans, it isn't a morale stat).
   * Above 0: top 10s in a row. Below 0: wrecks in a row (your race ended, or
   * you wrecked someone). Anything else resets it to 0.
   */
  streak: number;
}

export const FANS = {
  startFans: 500,
  startRep: 60,
  /** Fans for a win, a top 5, a top 10, and anything else. */
  finish: [600, 250, 120, 40],
  /** A race with no contact earns this much more. */
  cleanBonus: 0.25,
  /** Fans lost for each car wrecked. */
  wreckFans: 150,
  /** Rep for a clean race, per car wrecked, per contact past `freeContacts`. */
  repClean: 3,
  repWreck: -8,
  repContact: -1,
  freeContacts: 2,
  /** Wreck a car once, or touch it this many times in a race, and it's a rival. */
  rivalHits: 3,
  rivalRaces: 4,
  /** Sponsor appeal: fans for full marks, and the weights of fans, rep and stars. */
  appealFans: 100_000,
  appealWeights: [0.5, 0.2, 0.3],
} as const;

/** Hot streaks and wreck runs: what a run of races in a row does to the fans. */
export const STREAK = {
  /** Top 10s in a row before a hot streak counts. */
  hotFrom: 3,
  /** Extra fans, as a share of the race's fans, per race of a hot streak from `hotFrom`. */
  hotShare: 0.25,
  /** The most a hot streak adds. */
  hotMax: 1,
  /** Wrecks in a row before a wreck run counts. */
  coldFrom: 2,
  /** Fans lost per race of a wreck run from `coldFrom`, on top of the race's own. */
  coldFans: 150,
  /** The most a wreck run takes in one race. */
  coldMax: 600,
} as const;

/** The streak after a race: `top10` and `wreck` say how it went. */
export function nextStreak(streak: number, top10: boolean, wreck: boolean): number {
  if (wreck) return Math.min(0, streak) - 1;
  if (top10) return Math.max(0, streak) + 1;
  return 0;
}

/** Hot streak bonus share for a streak, 0 when not hot. */
export function hotBonus(streak: number): number {
  if (streak < STREAK.hotFrom) return 0;
  return Math.min(STREAK.hotMax, STREAK.hotShare * (streak - STREAK.hotFrom + 1));
}

/** Fans a wreck run costs this race, 0 when not in one. */
export function coldCost(streak: number): number {
  const run = -streak;
  if (run < STREAK.coldFrom) return 0;
  return Math.min(STREAK.coldMax, STREAK.coldFans * (run - STREAK.coldFrom + 1));
}

export function newFans(): FanState {
  return { fans: FANS.startFans, rep: FANS.startRep, rivals: [], streak: 0 };
}

export interface FanResult {
  state: FanState;
  /** Fans gained (or lost) this race. */
  fans: number;
  rep: number;
  /** Car numbers that became rivals in this race. */
  newRivals: string[];
  /** Of `fans`, what the hot streak added or the wreck run took. */
  streakFans: number;
}

/** After a race: fans and rep from the finish, how clean it was and the streak, and new rivals. */
export function afterRace(state: FanState, race: RaceState): FanResult {
  const P = playerCar(race);
  const pos = race.player.out ? race.cars.length : position(race, P);
  const st = race.stats;
  const f = FANS.finish;
  let fans: number = pos === 1 ? f[0] : pos <= 5 ? f[1] : pos <= 10 ? f[2] : f[3];
  const clean = st.contacts === 0;
  if (clean) fans *= 1 + FANS.cleanBonus;
  const streak = nextStreak(
    state.streak ?? 0,
    pos <= 10 && !race.player.out,
    race.player.out || st.wrecked.length > 0,
  );
  const streakFans = Math.round(fans * hotBonus(streak)) - coldCost(streak);
  fans += streakFans;
  fans -= st.wrecked.length * FANS.wreckFans;
  fans = Math.round(fans);

  const rep =
    (clean ? FANS.repClean : 0) +
    st.wrecked.length * FANS.repWreck +
    Math.max(0, st.contacts - FANS.freeContacts) * FANS.repContact;

  // Rivals: anyone wrecked, or hit again and again.
  const num = (id: number) => race.cars[id]?.num;
  const count = new Map<string, number>();
  for (const id of st.hits) {
    const n = num(id);
    if (n) count.set(n, (count.get(n) ?? 0) + 1);
  }
  const angry = new Set<string>();
  for (const id of st.wrecked) {
    const n = num(id);
    if (n) angry.add(n);
  }
  for (const [n, c] of count) if (c >= FANS.rivalHits) angry.add(n);

  // Old rivals cool off one race at a time; a new incident starts the clock again.
  const rivals: Rival[] = [];
  for (const r of state.rivals) {
    if (angry.has(r.num)) continue;
    if (r.races > 1) rivals.push({ num: r.num, races: r.races - 1 });
  }
  const newRivals = [...angry].filter((n) => !state.rivals.some((r) => r.num === n));
  for (const n of angry) rivals.push({ num: n, races: FANS.rivalRaces });

  return {
    state: {
      fans: Math.max(0, state.fans + fans),
      rep: Math.min(100, Math.max(0, state.rep + rep)),
      rivals,
      streak,
    },
    fans,
    rep,
    newRivals,
    streakFans,
  };
}

/** Car numbers to pass to the race as `rivals`. */
export function rivalNumbers(state: FanState): string[] {
  return state.rivals.map((r) => r.num);
}

/** How appealing the driver is to sponsors, 0 to 1. */
export function appeal(state: FanState, stars: number): number {
  const [wf, wr, ws] = FANS.appealWeights;
  const fans = Math.min(1, state.fans / FANS.appealFans);
  const rep = state.rep / 100;
  const s = Math.min(1, Math.max(0, (stars - 0.5) / 4.5));
  return wf * fans + wr * rep + ws * s;
}
