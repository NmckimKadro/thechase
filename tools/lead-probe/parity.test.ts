/**
 * Parity probe: the bot alone against one equal-car AI driver of each star
 * rating (neutral cars, Legend), the best green lap of each, per track. With
 * equal cars a 5-star AI should lap about as fast as the bot's swoop.
 *
 *   PARITY=1 npx vitest run tools/lead-probe/parity --silent=false   # PROBE_TRACKS=lone-pine,red-mesa
 */
import { describe, it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import { runBotRace } from '../../src/sim';

const ON = Boolean(process.env.PARITY);
const IDS = process.env.PROBE_TRACKS?.split(',');

describe.skipIf(!ON)('parity probe', () => {
  it('laps', () => {
    const lines = ['track            kind          bot    AI 5*   AI 4*   AI 3*   AI 2* (best laps, s)'];
    for (const track of TRACKS.filter((t) => !IDS || IDS.includes(t.id))) {
      if (track.push > 0) continue;
      const laps = Math.max(4, Math.round(5000 / track.length));
      const row = [track.id.padEnd(16), track.kind.padEnd(12)];
      let bot = 0;
      const ai: number[] = [];
      for (const stars of [5, 4, 3, 2]) {
        // The AI starts in front, in clean air; the bot's lap is from a race alone.
        const r = runBotRace(
          {
            seed: 11,
            difficulty: 'legend',
            fieldSize: 2,
            laps,
            playerSlot: 1,
            track,
            aiTraits: [{ rating: stars, style: 'clean', car: 0 }],
          },
          600,
        );
        bot = runBotRace(
          { seed: 11, difficulty: 'legend', fieldSize: 1, laps, playerSlot: 0, track },
          600,
        ).race.stats.bestLap;
        ai.push(r.race.stats.fieldBest);
      }
      row.push(bot.toFixed(2).padStart(6), ...ai.map((x) => x.toFixed(2).padStart(7)));
      lines.push(row.join(' '));
    }
    console.log(lines.join('\n'));
  }, 600_000);
});
