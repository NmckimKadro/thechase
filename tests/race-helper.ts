/**
 * Races for tests: the 3D race run with no hands (the test driver in your
 * car), cached so tests that read the same race don't run it twice.
 */
import { fieldConfig, runRace } from '../src/chase/plan';
import type { RaceConfig, RaceResult } from '../src/sim';

const cache = new Map<string, RaceResult>();

/** A whole race from a plan, cached by seed, track, grid and laps. */
export function raceOf(config: RaceConfig, laps?: number): RaceResult {
  const key = JSON.stringify([
    config.seed,
    config.difficulty,
    config.track.id,
    config.track.power ?? 1,
    config.playerSlot,
    config.aiNumbers,
    config.aiTraits,
    config.car ?? null,
    config.setup ?? null,
    config.balance ?? null,
    config.rivals ?? [],
    laps ?? config.laps,
  ]);
  let r = cache.get(key);
  if (!r) {
    r = runRace(config, laps ? { laps } : {}).result;
    cache.set(key, r);
  }
  return r;
}

/** A race on a plain field of roster drivers. */
export function plainRace(o: Parameters<typeof fieldConfig>[0]): RaceResult {
  return raceOf(fieldConfig(o));
}
