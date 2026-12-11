/**
 * The race log on the device: the last runs under `thechase.runs.v1`, read in
 * the browser console with `localStorage.getItem('thechase.runs.v1')`.
 */
import { addRun, type RunRecord } from '../chase/run-log';
import type { KeyValueStore } from './settings';

export const RUNS_KEY = 'thechase.runs.v1';

export function loadRuns(store: KeyValueStore | null): RunRecord[] {
  try {
    const raw = store?.getItem(RUNS_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list)
      ? (list as RunRecord[]).filter((r) => r && r.v === 1 && typeof r.track === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Add a run and save. Storage being full or switched off just skips it. */
export function saveRun(store: KeyValueStore | null, run: RunRecord): void {
  try {
    store?.setItem(RUNS_KEY, JSON.stringify(addRun(loadRuns(store), run)));
  } catch {
    // Nothing to do: the log is a nice-to-have.
  }
}
