/**
 * A race in progress, saved on the device so closing the app doesn't lose it.
 * The sim state is plain data (the RNGs are numbers), so a saved race picks up
 * exactly where it stopped and runs the same way from there. The track is saved
 * by id and looked up again on load.
 */
import type { InputRecord, RaceConfig, RaceState } from '../sim';
import type { Track } from '../sim/track';
import type { KeyValueStore } from './settings';

export const SAVED_RACE_KEY = 'thechase.race.v1';
/**
 * 2: the race carries its setup and input log. 3: cars run their real teams'
 * numbers, so a race saved with the old numbers is dropped.
 */
const VERSION = 3;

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
      setup: { ...race.setup, track: undefined },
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
      Number.isFinite(r.incidentRng.state) &&
      Number.isFinite(r.tick) &&
      Array.isArray(r.inputs) &&
      typeof r.setup === 'object';
    if (!ok) return null;
    return {
      ...r,
      config: { ...r.config, track },
      setup: { ...r.setup, track },
      track,
      // Saves from before leaders were tracked.
      stats: {
        ...r.stats,
        leaders: r.stats.leaders ?? [],
        hits: r.stats.hits ?? [],
        wrecked: r.stats.wrecked ?? [],
        draftSeconds: r.stats.draftSeconds ?? 0,
        restartGains: r.stats.restartGains ?? 0,
        restartFrom: r.stats.restartFrom ?? -1,
        lastLap: r.stats.lastLap ?? 0,
        lastLapNo: r.stats.lastLapNo ?? 0,
      },
      events: [],
      push: false,
      brake: false,
      brakeTime: 0,
    };
  } catch {
    return null;
  }
}

export const LAST_RACE_KEY = 'thechase.lastrace.v1';

/**
 * The last finished race: its setup (seed, field, drivers), the track id and
 * every input, so it can be replayed exactly for a bug report with
 * `replayRace(record.setup with its track, record.inputs)`.
 */
export interface RaceRecord {
  version: 1;
  trackId: string;
  setup: Omit<RaceConfig, 'track'>;
  inputs: InputRecord[];
  /** Where the player finished, to check the replay against. */
  position: number;
  ticks: number;
}

export function recordOf(race: RaceState, position: number): RaceRecord {
  const setup: Omit<RaceConfig, 'track'> & { track?: undefined } = {
    ...race.setup,
    track: undefined,
  };
  return {
    version: 1,
    trackId: race.track.id,
    setup,
    inputs: race.inputs,
    position,
    ticks: race.tick,
  };
}

export function saveLastRace(store: KeyValueStore | null, race: RaceState, position: number): void {
  if (!store) return;
  try {
    store.setItem(LAST_RACE_KEY, JSON.stringify(recordOf(race, position)));
  } catch {
    // Storage full or blocked: no replay for this one.
  }
}

export function loadLastRace(store: KeyValueStore | null): RaceRecord | null {
  if (!store) return null;
  try {
    const raw = store.getItem(LAST_RACE_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<RaceRecord>;
    if (r.version !== 1 || typeof r.trackId !== 'string' || !r.setup || !Array.isArray(r.inputs)) {
      return null;
    }
    return r as RaceRecord;
  } catch {
    return null;
  }
}
