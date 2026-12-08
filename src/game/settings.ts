/**
 * Player settings, saved on the device. A small save layer: one JSON object in
 * localStorage, checked field by field on load so a bad or old save never
 * breaks the game. The career save will live next to it in Phase 3.
 */
import type { Difficulty } from '../sim';
import { readControls, type ControlScheme } from '../ui/controls';
import type { RaceLength } from '../data/race-length';
import { DEFAULT_NUMBER, readCarNumber } from '../data/car-number';

export const FIELD_SIZES = [10, 20, 40] as const;
export type FieldSize = (typeof FIELD_SIZES)[number];

export interface Settings {
  difficulty: Difficulty;
  fieldSize: FieldSize;
  /** The track picked on the menu (an id from src/data/tracks.ts). */
  trackId: string;
  /** Short, Medium or Long: about 5, 10 or 15 minutes. */
  raceLength: RaceLength;
  /** Gas and Brake under the left thumb, lanes under the right. */
  leftHanded: boolean;
  /** How the car is driven: classic buttons, two pedals with swipes, or Brake only. */
  controls: ControlScheme;
  /**
   * The player picked a scheme in Settings. Until then they get the default,
   * Brake only (Nolan, Dec 8), even if an older save stored Classic.
   */
  controlsPicked: boolean;
  /** No camera roll or shake, no pulsing or sliding UI. */
  reducedMotion: boolean;
  /** Spotter warnings in yellow and blue instead of red and green. */
  colorBlind: boolean;
  /** Bigger small text: labels, tips, menus. */
  largeText: boolean;
  /** Engine, tones and spotter calls. */
  sound: boolean;
  /** Vibration on contact, green and the finish (where the phone supports it). */
  haptics: boolean;
  /** The first-run tutorial has been played (or skipped). */
  tutorialDone: boolean;
  /** The player's car number (the sponsor paints the rest of the car). */
  number: string;
  /** Quick race: the series picked (an id from src/data/ladder.ts). */
  quickSeries: string;
  /** Quick race: the car number of the driver picked in that series. */
  quickDriver: string;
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
    trackId: 'lone-pine',
    raceLength: 'short',
    leftHanded: false,
    controls: 'brake',
    controlsPicked: false,
    reducedMotion: prefersReducedMotion,
    colorBlind: false,
    largeText: false,
    sound: true,
    haptics: true,
    tutorialDone: false,
    number: DEFAULT_NUMBER,
    quickSeries: 'premier',
    quickDriver: '22',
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
  if (r.raceLength === 'short' || r.raceLength === 'medium' || r.raceLength === 'long') {
    out.raceLength = r.raceLength;
  }
  out.number = readCarNumber(r.number, r.paint);
  if (r.controlsPicked === true) {
    out.controls = readControls(r.controls);
    out.controlsPicked = true;
  }
  if (typeof r.trackId === 'string' && /^[a-z0-9-]{1,40}$/.test(r.trackId)) out.trackId = r.trackId;
  if (typeof r.quickSeries === 'string' && /^[a-z]{1,20}$/.test(r.quickSeries)) {
    out.quickSeries = r.quickSeries;
  }
  if (typeof r.quickDriver === 'string' && /^\d{1,2}$/.test(r.quickDriver)) {
    out.quickDriver = r.quickDriver;
  }
  for (const key of [
    'leftHanded',
    'reducedMotion',
    'colorBlind',
    'largeText',
    'sound',
    'haptics',
    'tutorialDone',
  ] as const) {
    const v = r[key];
    if (typeof v === 'boolean') out[key] = v;
  }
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
