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
    // Paper: menus and career screens.
    ['paper ink', color.paperInk, 'paper', color.paper],
    ['paper ink', color.paperInk, 'paper sunk', color.paperSunk],
    ['paper ink', color.paperInk, 'paper bright', color.paperBright],
    ['paper ink', color.paperInk, 'selected', color.paperSelected],
    ['paper ink muted', color.paperInkMuted, 'paper', color.paper],
    ['paper ink muted', color.paperInkMuted, 'paper sunk', color.paperSunk],
    ['paper ink muted', color.paperInkMuted, 'selected', color.paperSelected],
    ['paper accent', color.paperAccent, 'paper', color.paper],
    ['paper accent', color.paperAccent, 'selected', color.paperSelected],
    ['paper clear', color.paperClear, 'paper', color.paper],
    ['paper caution', color.paperCaution, 'paper', color.paper],
    ['paper bright', color.paperBright, 'red (buttons on paper)', color.red],
    ['paper bright', color.paperBright, 'paper accent', color.paperAccent],
    ['chalk', color.chalk, 'infield', color.infield],
    ['chalk muted', color.chalkMuted, 'infield', color.infield],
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
