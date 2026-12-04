/**
 * A bot driver for balance tests and, later, simulated careers. It drives the
 * way tools/sim-harness.js does: perfect launch, holds Push (on Pro it saves
 * tires below 30% until the last lap), and when it's within 22 units of the car
 * ahead it moves to whichever free neighboring lane has the most room.
 */
import {
  carAhead,
  createRace,
  playerCar,
  position,
  setPush,
  shiftLane,
  sideCar,
  step,
  type RaceConfig,
  type RaceState,
} from './race';
import { SIM_DT } from './tuning';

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
const CLOSE_GAP = 22;

export function runBotRace(config: RaceConfig, maxSeconds = 200): BotResult {
  const race = createRace(config);
  const P = playerCar(race);
  const pro = config.difficulty !== 'rookie';
  let t = 0;
  let blocked = 0;
  const contacts: Record<string, number> = {};
  let blocks = 0;
  while (race.phase !== 'finished' && t < maxSeconds) {
    if (race.phase === 'countdown' && race.clock >= LAUNCH_AT) setPush(race, true);
    if (race.phase === 'race') {
      if (pro) {
        const lastLap = P.s > race.finishLine - race.track.length;
        setPush(race, race.player.tire > 30 || lastLap);
      }
      const [ahead, gap] = carAhead(race, P);
      if (ahead && gap < CLOSE_GAP && Math.abs(P.lane - P.laneTarget) < 0.05) {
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
