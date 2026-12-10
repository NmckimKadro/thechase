/**
 * Lead probe: does anyone race the leader? Real career races (the series'
 * roster, grid and AI traits) with the player on a top team (every shop at
 * LEAD_SHOP, default 9) and a driver of LEAD_STARS (default 4), started from
 * P1 to P3. The bot drives. Prints wins, laps led, the lead at the flag and
 * at half distance (seconds), how often the lead was lost after it was taken,
 * and the share of led laps with a car within a second.
 *
 *   LEAD_RACES=40 npx vitest run tools/lead-probe --silent=false   # LEAD_SERIES=regional,premier LEAD_DIFFS=rookie,pro
 */
import { describe, it } from 'vitest';
import { LADDER, seriesTrack } from '../../src/data/ladder';
import { lapsFor } from '../../src/data/race-length';
import { newCareer, raceSetup } from '../../src/career/career';
import { newSeason } from '../../src/career/season';
import { newShop } from '../../src/career/facilities';
import { newDriver } from '../../src/career/driver';
import { runBotRace, runningOrder } from '../../src/sim';
import type { Difficulty } from '../../src/sim';

const RACES = Number(process.env.LEAD_RACES ?? 0);
const SHOP = Number(process.env.LEAD_SHOP ?? 9);
const STARS = Number(process.env.LEAD_STARS ?? 4);
const SERIES = process.env.LEAD_SERIES?.split(',');
const DIFFS = (process.env.LEAD_DIFFS?.split(',') ?? ['rookie', 'pro', 'legend']) as Difficulty[];
const LENGTH = (process.env.LEAD_LENGTH ?? 'short') as 'short' | 'medium' | 'long';

describe.skipIf(!RACES)('lead probe', () => {
  it(
    'leading',
    () => {
      const lines = [
        `shop ${SHOP}, driver ${STARS} stars, ${LENGTH}; bot from P1-P3`,
        'series     diff     wins  led%  lostLead  gap@half  gap@flag  pressed%',
      ];
      for (const series of LADDER.filter((s) => !SERIES || SERIES.some((x) => s.id.includes(x)))) {
        for (const diff of DIFFS) {
          let wins = 0, ledShare = 0, lost = 0, half = 0, flag = 0, pressed = 0, pressN = 0;
          for (let i = 0; i < RACES; i++) {
            let c = newCareer(9000 + i, diff, LENGTH);
            c = {
              ...c,
              seriesId: series.id,
              season: newSeason(series, 1),
              shop: newShop({ engine: SHOP, chassis: SHOP, body: SHOP }),
              driver: newDriver(STARS),
            };
            const setup = raceSetup(c);
            if (!setup) continue;
            // Every round of the schedule in turn (the grid stays round 1's).
            const round = series.schedule[i % series.schedule.length]!;
            const track = seriesTrack(series, round);
            const config = { ...setup.config, track, laps: lapsFor(track, LENGTH), playerSlot: i % 3 };
            let leadLaps = 0, laps = 0, hadLead = false, lostN = 0, wasLeader = false;
            let halfGap = 0, close = 0, ledTicks = 0;
            const halfLap = Math.ceil(config.laps / 2);
            let lastLap = 0;
            const r = runBotRace(config, 3000, (race) => {
              if (race.phase !== 'race' || race.caution) return;
              const order = runningOrder(race);
              const leader = order[0]!;
              const me = race.cars.find((x) => x.isPlayer)!;
              const lead = leader === me;
              if (lead) {
                hadLead = true;
                ledTicks++;
                const second = order[1]!;
                const gapS = (me.s - second.s) / Math.max(1, me.v);
                if (gapS < 1) close++;
              } else if (wasLeader) lostN++;
              wasLeader = lead;
              if (race.lap !== lastLap) {
                lastLap = race.lap;
                laps++;
                if (lead) leadLaps++;
                if (race.lap === halfLap) {
                  const second = order[1]!;
                  halfGap = lead ? (me.s - second.s) / Math.max(1, me.v) : -(leader.s - me.s) / Math.max(1, leader.v);
                }
              }
            });
            void hadLead;
            const race = r.race;
            const order = runningOrder(race);
            const me = race.cars.find((x) => x.isPlayer)!;
            const flagGap =
              order[0] === me
                ? (me.s - order[1]!.s) / Math.max(1, me.v)
                : -(order[0]!.s - me.s) / Math.max(1, order[0]!.v);
            if (r.position === 1) wins++;
            ledShare += laps ? leadLaps / laps : 0;
            lost += lostN;
            half += halfGap;
            flag += flagGap;
            if (ledTicks) {
              pressed += close / ledTicks;
              pressN++;
            }
          }
          lines.push(
            `${series.id.padEnd(10)} ${diff.padEnd(7)} ${((wins / RACES) * 100).toFixed(0).padStart(4)}%  ${((ledShare / RACES) * 100).toFixed(0).padStart(3)}%  ${(lost / RACES).toFixed(1).padStart(8)}  ${(half / RACES).toFixed(1).padStart(8)}  ${(flag / RACES).toFixed(1).padStart(8)}  ${pressN ? ((pressed / pressN) * 100).toFixed(0).padStart(7) : '      -'}%`,
          );
        }
      }
      console.log(lines.join('\n'));
    },
    3_600_000,
  );
});
