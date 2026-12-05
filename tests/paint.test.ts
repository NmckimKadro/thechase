import { afterEach, describe, expect, it } from 'vitest';
import { defaultPaint, PAINT_COLORS, readPaint, stepNumber } from '../src/data/paint';
import {
  carNumber,
  DRIVERS,
  driverByNumber,
  PLAYER,
  setActiveRoster,
  setPlayerPaint,
  takenNumbers,
} from '../src/data/roster';
import { loadSettings, SETTINGS_KEY } from '../src/game/settings';

afterEach(() => {
  setActiveRoster(DRIVERS);
  setPlayerPaint(defaultPaint());
});

describe('paint scheme', () => {
  it('reads a saved scheme field by field', () => {
    const p = readPaint({
      number: '7',
      body: PAINT_COLORS[5],
      trim: '#123456',
      numberColor: PAINT_COLORS[8],
      pattern: 'twin',
      mark: 'nope',
    });
    expect(p.number).toBe('7');
    expect(p.body).toBe(PAINT_COLORS[5]);
    expect(p.trim).toBe(defaultPaint().trim);
    expect(p.numberColor).toBe(PAINT_COLORS[8]);
    expect(p.pattern).toBe('twin');
    expect(p.mark).toBe(defaultPaint().mark);
    expect(readPaint({ number: '123' }).number).toBe('88');
    expect(readPaint(null)).toEqual(defaultPaint());
  });

  it('keeps the default car looking like it did before the paint shop', () => {
    setPlayerPaint(defaultPaint());
    expect(PLAYER.sponsor.primary).toBe('#e8332a');
    expect(PLAYER.sponsor.secondary).toBe('#f1f0ea');
    expect(PLAYER.sponsor.mark).toBe('chevron');
  });

  it('steps numbers round 0 to 99 and skips numbers other drivers run', () => {
    expect(stepNumber('98', 1, new Set())).toBe('99');
    expect(stepNumber('99', 1, new Set())).toBe('0');
    expect(stepNumber('0', -1, new Set())).toBe('99');
    expect(stepNumber('2', 1, new Set(['3', '4']))).toBe('5');
  });

  it('shows the painted number but keeps the player id', () => {
    const free = stepNumber('0', 1, takenNumbers());
    setPlayerPaint({ ...defaultPaint(), number: free });
    expect(carNumber(PLAYER.number)).toBe(free);
    expect(carNumber('3')).toBe('3');
    expect(driverByNumber(PLAYER.number)).toBe(PLAYER);
  });

  it('falls back to the player id when a driver in the series runs that number', () => {
    const taken = DRIVERS[0]?.number ?? '3';
    setPlayerPaint({ ...defaultPaint(), number: taken });
    expect(carNumber(PLAYER.number)).toBe(PLAYER.number);
  });

  it('saves with the settings', () => {
    const paint = { ...defaultPaint(), number: '12', pattern: 'roof' as const };
    const store = new Map<string, string>([[SETTINGS_KEY, JSON.stringify({ paint })]]);
    const s = loadSettings({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
    });
    expect(s.paint).toEqual(paint);
  });
});
