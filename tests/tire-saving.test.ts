import { describe, expect, it } from 'vitest';
import { runBotRace, type BotOptions } from '../src/sim/bot';
import { trackById } from '../src/data/tracks';
import { lapsFor } from '../src/data/race-length';

/**
 * Phase 2 exit check: on Pro, saving tires beats always pushing by at least two
 * places on average in a Long race where tires wear (the short track). Slow, so
 * it only runs with TIRE_RACES set: `npm run balance:tires`.
 */
const RACES = Number(process.env.TIRE_RACES ?? 0);

describe.skipIf(!RACES)('tire saving pays off', () => {
  it('Long race at Cedar Hollow on Pro: easing off in the turns beats always pushing', () => {
    const track = trackById('cedar-hollow');
    const laps = lapsFor(track, 'long');
    const avg = (opt: BotOptions) => {
      let sum = 0;
      let tire = 0;
      for (let i = 0; i < RACES; i++) {
        const r = runBotRace(
          { seed: 9000 + i, difficulty: 'pro', fieldSize: 20, laps, playerSlot: 12, track },
          5000,
          undefined,
          opt,
        );
        sum += r.position;
        tire += r.race.player.tire;
      }
      return { pos: sum / RACES, tire: tire / RACES };
    };
    const push = avg({});
    const save = avg({ liftInTurns: true });
    console.log(
      `tires: always push P${push.pos.toFixed(2)} (${push.tire.toFixed(0)}% left), save P${save.pos.toFixed(2)} (${save.tire.toFixed(0)}% left)`,
    );
    expect(push.pos - save.pos).toBeGreaterThanOrEqual(2);
  }, 1_800_000);
});
