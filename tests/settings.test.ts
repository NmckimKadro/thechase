import { describe, expect, it } from 'vitest';
import { newCareer, raceSetup, setRaceOptions } from '../src/career/career';
import { difficultyAbout, lengthLine, restartWarning, TOGGLE_GROUPS } from '../src/ui/settings';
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

describe('settings screen', () => {
  it('shows every device toggle once', () => {
    const keys = TOGGLE_GROUPS.flatMap((g) => g.rows.map((r) => r.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(
      ['colorBlind', 'haptics', 'largeText', 'leftHanded', 'reducedMotion', 'sound'].sort(),
    );
  });

  it('changes the career race options from the next race on', () => {
    const c = newCareer(3, 'rookie', 'short', {
      name: { first: 'Sam', last: 'Rivers' },
      face: 0,
      teamId: '',
    });
    const before = raceSetup(c);
    const after = raceSetup(setRaceOptions(c, { difficulty: 'legend', length: 'long' }));
    expect(after?.config.difficulty).toBe('legend');
    expect(after?.config.laps).toBeGreaterThan(before?.config.laps ?? Infinity);
    expect(setRaceOptions(c, { length: 'medium' }).difficulty).toBe('rookie');
    expect(lengthLine(c, 'long')).toMatch(/^Next race: \d+ laps at .+, about 15 minutes\.$/);
    expect(lengthLine(null, 'medium')).toContain('10 minutes');
    expect(difficultyAbout('legend')).toContain('ends your race');
  });

  it('says what a restart deletes', () => {
    const c = newCareer(3, 'pro', 'short', {
      name: { first: 'Sam', last: 'Rivers' },
      face: 0,
      teamId: '',
    });
    const w = restartWarning(c);
    expect(w.body).toContain("Sam Rivers's career is deleted: 1 season, 0 wins and 50 CC");
    expect(w.body).toContain("can't be undone");
  });
});
