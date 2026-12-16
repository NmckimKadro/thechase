import { describe, expect, it } from 'vitest';
import { color, text, textLarge } from '../src/ui/tokens';
import { createTutorial, tutorialProgress, TUTORIAL_STEPS } from '../src/ui/tutorial';
import { defaultSettings, loadSettings, SETTINGS_KEY } from '../src/game/settings';

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe('accessibility', () => {
  // Text and the surfaces it sits on. 4.5:1 is WCAG AA for body text.
  const pairs: [string, string, string, string][] = [
    ['ink', color.ink, 'surface', color.surface],
    ['ink muted', color.inkMuted, 'surface', color.surface],
    ['ink muted', color.inkMuted, 'sunk', color.surfaceSunk],
    ['ink muted', color.inkMuted, 'selected', color.flagDeep],
    ['ink', color.ink, 'red (Gas, main buttons)', color.red],
    ['ink', color.ink, 'red deep', color.redDeep],
    ['flag', color.flag, 'surface', color.surface],
    ['danger', color.danger, 'sunk', color.surfaceSunk],
    ['clear', color.clear, 'sunk', color.surfaceSunk],
    ['draft', color.draft, 'sunk', color.surfaceSunk],
    ['caution', color.caution, 'surface', color.surface],
    // The black field: menus and career screens.
    ['field ink', color.fieldInk, 'field', color.field],
    ['field ink', color.fieldInk, 'field sunk', color.fieldSunk],
    ['field ink', color.fieldInk, 'pick (buttons, selected)', color.pick],
    ['field ink muted', color.fieldInkMuted, 'field', color.field],
    ['field ink muted', color.fieldInkMuted, 'field sunk', color.fieldSunk],
    ['field ink muted', color.fieldInkMuted, 'pick (buttons, selected)', color.pick],
    ['gold (you, highlights)', color.gold, 'field', color.field],
    ['gold', color.gold, 'pick (your row)', color.pick],
    ['field clear', color.fieldClear, 'field', color.field],
    ['field danger', color.fieldDanger, 'field', color.field],
    ['white', color.white, 'red (Race, main buttons)', color.red],
    ['deep', color.deep, 'strip', color.strip],
    ['deep', color.deep, 'gold (plates, your spot)', color.gold],
    ['deep', color.deep, 'white (pylon spots)', color.white],
  ];
  for (const [fgName, fg, bgName, bg] of pairs) {
    it(`${fgName} on ${bgName} passes AA`, () => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('the larger text setting only makes text bigger', () => {
    for (const [k, v] of Object.entries(textLarge)) {
      expect(v).toBeGreaterThan(text[k as keyof typeof text]);
    }
    expect(text.xs).toBeGreaterThanOrEqual(11);
  });

  it('larger text is saved and off by default', () => {
    expect(defaultSettings().largeText).toBe(false);
    const store = new Map([[SETTINGS_KEY, JSON.stringify({ largeText: true })]]);
    const s = loadSettings({ getItem: (k) => store.get(k) ?? null, setItem: () => undefined });
    expect(s.largeText).toBe(true);
  });

  it('numbers the lessons and stops counting at the end', () => {
    const t = createTutorial();
    expect(tutorialProgress(t)).toEqual({ step: 1, of: TUTORIAL_STEPS.length - 1 });
    t.index = TUTORIAL_STEPS.length - 1;
    expect(tutorialProgress(t)).toBeNull();
  });
});
