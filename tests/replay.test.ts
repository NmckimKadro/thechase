import { describe, expect, it } from 'vitest';
import { position, playerCar, replayRace, runBotRace } from '../src/sim';
import { trackById } from '../src/data/tracks';
import { loadLastRace, saveLastRace } from '../src/game/saved-race';

describe('input log and replay', () => {
  it('replays a whole race from its seed and inputs, tick for tick', () => {
    for (const difficulty of ['rookie', 'pro', 'legend'] as const) {
      const track = trackById('cedar-hollow');
      const r = runBotRace(
        { seed: 77, difficulty, fieldSize: 20, laps: 12, playerSlot: 12, track },
        600,
      );
      expect(r.race.inputs.length).toBeGreaterThan(10);
      const again = replayRace(r.race.setup, r.race.inputs);
      expect(again.phase).toBe(r.race.phase);
      expect(again.tick).toBe(r.race.tick);
      expect(again.cars.map((c) => c.s)).toEqual(r.race.cars.map((c) => c.s));
      expect(position(again, playerCar(again))).toBe(r.position);
      expect(again.stats).toEqual(r.race.stats);
    }
  }, 30_000);

  it('the last race is kept with its track id and replays from storage', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const track = trackById('bayshore');
    const r = runBotRace(
      { seed: 5, difficulty: 'pro', fieldSize: 10, laps: 3, playerSlot: 6, track },
      300,
    );
    saveLastRace(store, r.race, r.position);
    const rec = loadLastRace(store);
    if (!rec) throw new Error('no record');
    expect(rec.trackId).toBe('bayshore');
    const again = replayRace({ ...rec.setup, track: trackById(rec.trackId) }, rec.inputs);
    expect(position(again, playerCar(again))).toBe(rec.position);
    expect(again.tick).toBe(rec.ticks);
  });
});
