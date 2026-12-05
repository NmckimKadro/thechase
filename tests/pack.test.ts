import { describe, it } from 'vitest';
import { TRACKS } from '../src/data/tracks';
import { runBotRace } from '../src/sim/bot';
import { runningOrder, type Difficulty } from '../src/sim/race';

/**
 * Pack racing on the superspeedways: how hard the lead is to hold. The bot
 * starts on the pole, then from mid-pack, at 20 and 40 cars over about
 * 25,000 units. Prints win rate, the share of green-flag time the bot leads,
 * and lead changes (any car, held for a second) per race. Slow, so it only runs with PACK_RACES
 * set: `npm run balance:pack`.
 */
const RACES = Number(process.env.PACK_RACES ?? 0);
const SUPERSPEEDWAYS = TRACKS.filter((t) => t.kind === 'superspeedway');
/** Optional filters, e.g. PACK_FIELDS=40 PACK_DIFFS=pro PACK_SLOTS=pole. */
const FIELDS = (process.env.PACK_FIELDS ?? '20,40').split(',').map(Number);
const DIFFS = (process.env.PACK_DIFFS ?? 'pro,legend').split(',') as Difficulty[];
const SLOTS = (process.env.PACK_SLOTS ?? 'pole,mid').split(',');

describe.skipIf(!RACES)('pack racing', () => {
  for (const track of SUPERSPEEDWAYS) {
    it(
      track.name,
      () => {
        const laps = Math.round(25000 / track.length);
        for (const fieldSize of FIELDS) {
          for (const difficulty of DIFFS) {
            for (const slot of SLOTS.map((k) => (k === 'pole' ? 0 : Math.round(fieldSize * 0.6)))) {
              let wins = 0;
              let sum = 0;
              let leadTicks = 0;
              let greenTicks = 0;
              let changes = 0;
              for (let i = 0; i < RACES; i++) {
                let leader = -1;
                let challenger = -1;
                let held = 0;
                const r = runBotRace(
                  { seed: 7000 + i, difficulty, fieldSize, laps, playerSlot: slot, track },
                  1500,
                  (race) => {
                    if (race.phase !== 'race' || race.caution) return;
                    const first = runningOrder(race)[0];
                    if (!first) return;
                    greenTicks++;
                    if (first.isPlayer) leadTicks++;
                    // A lead change counts once the new leader has held it a second
                    // (side by side, the nose in front swaps back and forth).
                    if (first.id === leader) {
                      held = 0;
                    } else if (first.id === challenger) {
                      if (++held >= 60) {
                        if (leader !== -1) changes++;
                        leader = first.id;
                        held = 0;
                      }
                    } else {
                      challenger = first.id;
                      held = leader === -1 ? 60 : 1;
                      if (leader === -1) leader = first.id;
                    }
                  },
                );
                if (r.position === 1) wins++;
                sum += r.position;
              }
              console.log(
                `${track.id} ${fieldSize} cars ${difficulty} from P${slot + 1}: ` +
                  `${((wins / RACES) * 100).toFixed(0)}% wins, avg P${(sum / RACES).toFixed(1)}, ` +
                  `leads ${((leadTicks / Math.max(1, greenTicks)) * 100).toFixed(0)}% of green, ` +
                  `${(changes / RACES).toFixed(1)} lead changes`,
              );
            }
          }
        }
      },
      3_600_000,
    );
  }
});
