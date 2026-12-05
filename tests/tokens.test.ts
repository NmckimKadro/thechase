import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cssVariables, touchMin } from '../src/ui/tokens';

const css = readFileSync(resolve(import.meta.dirname, '../src/ui/style.css'), 'utf8');

describe('design tokens', () => {
  it('every custom property the CSS uses is defined by the tokens', () => {
    const defined = new Set(Object.keys(cssVariables()));
    const local = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    const used = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] ?? '');
    // Capacitor's Android shell injects these (SystemBars insetsHandling: 'css').
    const native = (v: string) => v.startsWith('--safe-area-inset-');
    const missing = used.filter((v) => !defined.has(v) && !local.has(v) && !native(v));
    expect(missing).toEqual([]);
  });

  it('the CSS has no raw hex colors (use a token)', () => {
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  });

  it('touch targets are at least 44 px', () => {
    expect(touchMin).toBeGreaterThanOrEqual(44);
  });
});
