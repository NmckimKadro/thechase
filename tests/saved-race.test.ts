import { describe, expect, it } from 'vitest';
import { createRace, playerCar, setPush, step, type RaceState } from '../src/sim';
import { TRACKS, trackById } from '../src/data/tracks';
import { clearSavedRace, loadSavedRace, saveRace, SAVED_RACE_KEY } from '../src/game/saved-race';
import type { KeyValueStore } from '../src/game/settings';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}
const find = (id: string) => TRACKS.find((t) => t.id === id);

function midRace(): RaceState {
  const race = createRace({
    seed: 11,
    difficulty: 'pro',
    fieldSize: 20,
    laps: 30,
    playerSlot: 12,
    track: trackById('cedar-hollow'),
  });
  setPush(race, true);
  for (let i = 0; i < 60 * 90; i++) step(race);
  return race;
}

describe('saving a race in progress', () => {
  it('picks up exactly where it stopped and runs the same way', () => {
    const race = midRace();
    const store = memoryStore();
    saveRace(store, race);
    const back = loadSavedRace(store, find);
    if (!back) throw new Error('no saved race');
    expect(back.track.id).toBe('cedar-hollow');
    expect(back.clock).toBe(race.clock);
    // Run both on: the same seconds, the same inputs, the same race.
    setPush(back, true);
    for (let i = 0; i < 60 * 60; i++) {
      step(race);
      step(back);
    }
    expect(back.cars.map((c) => c.s)).toEqual(race.cars.map((c) => c.s));
    expect(back.player).toEqual(race.player);
    expect(back.stats).toEqual(race.stats);
    expect(playerCar(back).id).toBe(playerCar(race).id);
  });

  it('a finished or quit race leaves nothing to resume', () => {
    const store = memoryStore();
    const race = midRace();
    saveRace(store, race);
    clearSavedRace(store);
    expect(loadSavedRace(store, find)).toBeNull();
    race.phase = 'finished';
    saveRace(store, race);
    expect(loadSavedRace(store, find)).toBeNull();
  });

  it('ignores a broken, old or unknown save', () => {
    const store = memoryStore();
    store.setItem(SAVED_RACE_KEY, '{not json');
    expect(loadSavedRace(store, find)).toBeNull();
    saveRace(store, midRace());
    const ok = JSON.parse(store.data.get(SAVED_RACE_KEY) ?? '{}');
    store.setItem(SAVED_RACE_KEY, JSON.stringify({ ...ok, version: 0 }));
    expect(loadSavedRace(store, find)).toBeNull();
    store.setItem(SAVED_RACE_KEY, JSON.stringify({ ...ok, trackId: 'gone' }));
    expect(loadSavedRace(store, find)).toBeNull();
    store.setItem(SAVED_RACE_KEY, JSON.stringify({ ...ok, race: { ...ok.race, cars: [] } }));
    expect(loadSavedRace(store, find)).toBeNull();
    expect(loadSavedRace(null, find)).toBeNull();
  });
});
