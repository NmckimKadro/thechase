/**
 * Player settings, saved on the device. A small save layer: one JSON object in
 * localStorage, checked field by field on load so a bad or old save never
 * breaks the game. The career save will live next to it in Phase 3.
 */
import type { Difficulty } from '../sim';

export const FIELD_SIZES = [10, 20, 40] as const;
export type FieldSize = (typeof FIELD_SIZES)[number];

export interface Settings {
  difficulty: Difficulty;
  fieldSize: FieldSize;
  /** Gas and Brake under the left thumb, lanes under the right. */
  leftHanded: boolean;
  /** No camera roll or shake, no pulsing or sliding UI. */
  reducedMotion: boolean;
  /** Spotter warnings in yellow and blue instead of red and green. */
  colorBlind: boolean;
}

export const SETTINGS_KEY = 'thechase.settings.v1';

/** The storage calls the save layer needs (localStorage has them). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function defaultSettings(prefersReducedMotion = false): Settings {
  return {
    difficulty: 'rookie',
    fieldSize: 10,
    leftHanded: false,
    reducedMotion: prefersReducedMotion,
    colorBlind: false,
  };
}

export function loadSettings(store: KeyValueStore | null, prefersReducedMotion = false): Settings {
  const out = defaultSettings(prefersReducedMotion);
  let raw: unknown;
  try {
    const text = store?.getItem(SETTINGS_KEY);
    raw = text ? JSON.parse(text) : null;
  } catch {
    return out;
  }
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (r.difficulty === 'rookie' || r.difficulty === 'pro' || r.difficulty === 'legend') {
    out.difficulty = r.difficulty;
  }
  const field = FIELD_SIZES.find((f) => f === r.fieldSize);
  if (field) out.fieldSize = field;
  if (typeof r.leftHanded === 'boolean') out.leftHanded = r.leftHanded;
  if (typeof r.reducedMotion === 'boolean') out.reducedMotion = r.reducedMotion;
  if (typeof r.colorBlind === 'boolean') out.colorBlind = r.colorBlind;
  return out;
}

export function saveSettings(store: KeyValueStore | null, settings: Settings): void {
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode or a full disk: the game still plays, it just won't remember.
  }
}

/** localStorage when the browser allows it. */
export function deviceStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
