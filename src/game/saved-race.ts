/**
 * A race in progress, saved on the device so closing the app doesn't lose it.
 * The sim state is plain data (the RNGs are numbers), so a saved race picks up
 * exactly where it stopped and runs the same way from there. The track is saved
 * by id and looked up again on load.
 */
import type { RaceState } from '../sim';
import type { Track } from '../sim/track';
import type { KeyValueStore } from './settings';

export const SAVED_RACE_KEY = 'thechase.race.v1';
const VERSION = 1;

interface SavedRace {
  version: number;
  trackId: string;
  /** The race without its track (and with no pending events). */
  race: Omit<RaceState, 'track' | 'config' | 'events'> & {
    config: Omit<RaceState['config'], 'track'>;
  };
}

/** Save a race that's under way. A finished race clears the save instead. */
export function saveRace(store: KeyValueStore | null, race: RaceState): void {
  if (!store) return;
  if (race.phase === 'finished') {
    clearSavedRace(store);
    return;
  }
  // The track goes by id; pending events are for the UI and aren't kept.
  const saved = {
    version: VERSION,
    trackId: race.track.id,
    race: {
      ...race,
      track: undefined,
      events: undefined,
      config: { ...race.config, track: undefined },
    },
  };
  try {
    store.setItem(SAVED_RACE_KEY, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: the race just won't survive a restart.
  }
}

export function clearSavedRace(store: KeyValueStore | null): void {
  if (!store) return;
  try {
    store.setItem(SAVED_RACE_KEY, '');
  } catch {
    // Nothing to clear.
  }
}

/**
 * The saved race, or null when there isn't one or it doesn't check out (an old
 * version, a track that no longer exists, or anything malformed).
 */
export function loadSavedRace(
  store: KeyValueStore | null,
  trackFor: (id: string) => Track | undefined,
): RaceState | null {
  if (!store) return null;
  let raw: string | null;
  try {
    raw = store.getItem(SAVED_RACE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<SavedRace>;
    if (saved.version !== VERSION || typeof saved.trackId !== 'string' || !saved.race) return null;
    const track = trackFor(saved.trackId);
    if (!track) return null;
    const r = saved.race;
    const ok =
      (r.phase === 'countdown' || r.phase === 'race') &&
      Array.isArray(r.cars) &&
      r.cars.length === r.config.fieldSize &&
      r.cars.every(
        (c) => Number.isFinite(c.s) && Number.isFinite(c.v) && Number.isFinite(c.lane),
      ) &&
      r.playerIndex >= 0 &&
      r.playerIndex < r.cars.length &&
      Number.isFinite(r.clock) &&
      Number.isFinite(r.rng.state) &&
      Number.isFinite(r.aiRng.state) &&
      Number.isFinite(r.incidentRng.state);
    if (!ok) return null;
    return {
      ...r,
      config: { ...r.config, track },
      track,
      events: [],
      push: false,
      brake: false,
    };
  } catch {
    return null;
  }
}
