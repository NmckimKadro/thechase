/**
 * A bot driver for balance tests and, later, simulated careers. It drives the
 * way tools/sim-harness.js did: perfect launch, holds Gas but brakes just enough
 * before each corner to hit its lane's limit, and when it's within 22 units of the car
 * ahead it moves to whichever free neighboring lane has the most room. On
 * superspeedways it rides in line and pulls out only with two cars pushing it.
 */
import {
  brakeDecel,
  carAhead,
  swoopReach,
  turnLimit,
  createRace,
  playerCar,
  position,
  setBrake,
  setPush,
  shiftLane,
  sideCar,
  step,
  type RaceConfig,
  type RaceState,
} from './race';
import { COUNTDOWN_SECONDS, LANE_CHANGE_RATE, SIM_DT, SWOOP } from './tuning';
import { distanceToCorner, grooveAt, inCorner, turnProgress } from './track';

export interface BotResult {
  /** Finishing position, or fieldSize + 1 if the race hit the time limit. */
  position: number;
  finished: boolean;
  /** Seconds spent stuck within 22 units of a car ahead. */
  blockedSeconds: number;
  /** Contacts by kind (side, dump, dumped). */
  contacts: Record<string, number>;
  /** Times an AI car blocked the bot. */
  blocks: number;
  race: RaceState;
}

const LAUNCH_AT = 2.7;
/**
 * Distance the brake needs to shed speed from `v` to `limit`, having been
 * held `held` seconds already (it builds up from a lift, `brakeDecel`).
 */
function brakingDistance(v: number, limit: number, held: number): number {
  let d = 0;
  for (let i = 0; v > limit && i < 300; i++) {
    v -= brakeDecel(held) * SIM_DT;
    held += SIM_DT;
    d += v * SIM_DT;
  }
  return d;
}
const CLOSE_GAP = 22;
/** The swoop only moves into a lane with no slower car this close ahead. */
const SWOOP_ROOM = 40;
/** Superspeedways: the bot pulls out of line once this many cars push it. */
const PACK_PULL_OUT = 2;

/** How the bot drives. The default holds nothing back. */
export interface BotOptions {
  /** Stay off the bottom lane through the turns. */
  highLine?: boolean;
  /** Drive the old way: brake for every turn, no swoop. */
  noSwoop?: boolean;
}

export function runBotRace(
  config: RaceConfig,
  maxSeconds = 200,
  /** Called after every tick, before the events are cleared (for tests and probes). */
  onTick?: (race: RaceState) => void,
  options: BotOptions = {},
): BotResult {
  const race = createRace(config);
  const P = playerCar(race);
  let t = 0;
  let blocked = 0;
  const contacts: Record<string, number> = {};
  let blocks = 0;
  while (race.phase !== 'finished' && t < maxSeconds) {
    if (race.phase === 'countdown' && race.clock >= LAUNCH_AT) setPush(race, true);
    if (race.caution) {
      // Lined up for the restart: Gas just before green, as at the start.
      setBrake(race, false);
      setPush(race, race.caution.greenAt - race.clock <= COUNTDOWN_SECONDS - LAUNCH_AT);
    } else if (race.phase === 'race') {
      const swoop = swoopReach(race.track) > 0 && !options.noSwoop;
      const top = race.track.lanes - 1;
      const groove = grooveAt(race.track, P.s);
      // The lane for the turn ahead: the lowest groove lane (the bottom when
      // every lane is equal); the top lane rides the wall where that's the groove.
      const toCorner = distanceToCorner(race.track, P.s);
      let turnLane = groove ? (groove[0] ?? 0) : 0;
      // With a setup, the lane it made quickest (the groove unless it beats it).
      if (race.config.setup && race.config.setup.step !== 0) {
        const at = (L: number) =>
          turnLimit(race, { ...P, lane: L, s: P.s + toCorner + 1 }, swoop ? 1 : 0);
        let best = at(turnLane);
        for (let L = 0; L <= top; L++) {
          const v = at(L);
          if (v > best * 1.001) {
            best = v;
            turnLane = L;
          }
        }
      }
      const corner = inCorner(race.track, P.s);
      const settled = Math.abs(P.lane - P.laneTarget) < 0.05;
      // Brake (lift) for the corner: hit the limit it'll have right at the entry.
      const limit = corner
        ? turnLimit(race, P)
        : turnLimit(
            race,
            { ...P, lane: swoop ? turnLane : P.laneTarget, s: P.s + toCorner + 1 },
            swoop ? 1 : 0,
          );
      const brakeFor =
        (corner && P.v > limit + 1.5) ||
        (toCorner > 0 &&
          (race.brake
            ? P.v > limit + 0.3 // once on the brake, stay on it down to the limit
            : P.v > limit + 1 && toCorner < brakingDistance(P.v, limit + 1, 0) + 6));
      setBrake(race, brakeFor);
      setPush(race, !brakeFor);
      if (swoop) {
        // The swoop: up to the wall on the straight, down a lane at a time
        // so the dive lands in the sweet window, back up past the middle.
        const w = SWOOP.window[race.config.difficulty];
        // Only swoop into a lane with room: nobody alongside, nobody slower just ahead.
        const room = (L: number) =>
          !sideCar(race, L) &&
          !race.cars.some((o) => {
            if (o === P || Math.abs(o.lane - L) > 0.6) return false;
            const d = o.s - P.s;
            return d > 0 && d < SWOOP_ROOM && o.v < P.v + 1;
          });
        const t = -toCorner / Math.max(1, P.v);
        const drop = P.laneTarget - turnLane;
        const lead = drop / LANE_CHANGE_RATE;
        if (!corner && settled && drop > 0 && t >= w.sweetFrom + 0.03 - Math.max(0, lead - 0.6)) {
          if (room(P.laneTarget - 1)) shiftLane(race, -1);
        } else if (
          corner &&
          settled &&
          P.laneTarget < top &&
          turnProgress(race.track, P.s) >= SWOOP.riseFrom + 0.05
        ) {
          if (room(P.laneTarget + 1)) shiftLane(race, 1);
        } else if (!corner && settled && P.laneTarget < top && t < w.from - 0.2) {
          if (room(P.laneTarget + 1)) shiftLane(race, 1);
        }
      } else {
        if (
          options.highLine &&
          P.laneTarget === 0 &&
          settled &&
          toCorner > 0 &&
          toCorner < 80 &&
          !sideCar(race, 1)
        ) {
          shiftLane(race, 1);
        }
        // Into the groove for the next turn when the road is clear: the bot
        // knows every track's fast lane, like a good player.
        if (groove && settled && toCorner > 0 && toCorner < 120 && !groove.includes(P.laneTarget)) {
          const to = groove.reduce((a, b) =>
            Math.abs(b - P.laneTarget) < Math.abs(a - P.laneTarget) ? b : a,
          );
          const dir = to > P.laneTarget ? 1 : -1;
          if (!sideCar(race, P.laneTarget + dir)) shiftLane(race, dir);
        }
      }
      const [ahead, gap] = carAhead(race, P);
      // Superspeedways: ride in line (pushing the car ahead) and pull out only
      // with a line of your own behind you, which comes along.
      const packWait = race.track.push > 0 && (P.line ?? 0) < PACK_PULL_OUT;
      if (ahead && gap < CLOSE_GAP && Math.abs(P.lane - P.laneTarget) < 0.05 && !packWait) {
        blocked += SIM_DT;
        const options = [P.laneTarget - 1, P.laneTarget + 1].filter(
          (L) => L >= 0 && L <= race.track.lanes - 1 && !sideCar(race, L),
        );
        const first = options[0];
        if (first !== undefined) {
          let best = first;
          let bestGap = -1;
          for (const L of options) {
            let room = 1e9;
            for (const o of race.cars) {
              if (o !== P && Math.abs(o.laneTarget - L) < 0.5 && o.s > P.s) {
                room = Math.min(room, o.s - P.s);
              }
            }
            if (room > bestGap) {
              bestGap = room;
              best = L;
            }
          }
          shiftLane(race, best - P.laneTarget > 0 ? 1 : -1);
        }
      }
    }
    step(race);
    onTick?.(race);
    for (const e of race.events) {
      if (e.type === 'contact') contacts[e.kind] = (contacts[e.kind] ?? 0) + 1;
      if (e.type === 'block') blocks++;
    }
    race.events = [];
    t += SIM_DT;
  }
  const finished = race.phase === 'finished';
  return {
    position: finished ? position(race, P) : race.cars.length + 1,
    finished,
    blockedSeconds: blocked,
    contacts,
    blocks,
    race,
  };
}
