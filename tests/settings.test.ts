import { describe, expect, it } from 'vitest';
import {
  defaultSettings,
  loadSettings,
  saveSettings,
  SETTINGS_KEY,
  type KeyValueStore,
} from '../src/game/settings';

function memory(
  initial: Record<string, string> = {},
): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('settings save layer', () => {
  it('starts from defaults, following the reduced-motion preference', () => {
    expect(loadSettings(memory())).toEqual(defaultSettings());
    expect(loadSettings(null, true).reducedMotion).toBe(true);
  });

  it('round-trips', () => {
    const store = memory();
    const s = {
      ...defaultSettings(),
      difficulty: 'legend' as const,
      fieldSize: 40 as const,
      leftHanded: true,
      colorBlind: true,
    };
    saveSettings(store, s);
    expect(loadSettings(store)).toEqual(s);
  });

  it('ignores a broken or tampered save, field by field', () => {
    expect(loadSettings(memory({ [SETTINGS_KEY]: '{not json' }))).toEqual(defaultSettings());
    const s = loadSettings(
      memory({
        [SETTINGS_KEY]: JSON.stringify({
          difficulty: 'impossible',
          fieldSize: 33,
          leftHanded: true,
        }),
      }),
    );
    expect(s).toEqual({ ...defaultSettings(), leftHanded: true });
  });

  it('survives storage that throws', () => {
    const bad: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadSettings(bad)).toEqual(defaultSettings());
    expect(() => saveSettings(bad, defaultSettings())).not.toThrow();
  });
});
