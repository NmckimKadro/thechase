import { afterEach, describe, expect, it } from 'vitest';
import { newCareer } from '../src/career/career';
import { SPONSOR_POOL, sponsorLook } from '../src/career/sponsor';
import { readCarNumber, stepNumber } from '../src/data/car-number';
import { LADDER } from '../src/data/ladder';
import { ICONS, logoIcon } from '../src/data/logos';
import {
  carNumber,
  DRIVERS,
  driverByNumber,
  HOUSE_SPONSOR,
  PLAYER,
  setActiveRoster,
  setPlayerCar,
  takenNumbers,
} from '../src/data/roster';
import { contrast, nameInk } from '../src/game/logo-view';
import { loadSettings, SETTINGS_KEY } from '../src/game/settings';
import { color } from '../src/ui/tokens';

afterEach(() => {
  setActiveRoster(DRIVERS);
  setPlayerCar(HOUSE_SPONSOR, '88');
});

describe('sponsor logos', () => {
  it('gives every offer sponsor an icon that fits its name', () => {
    expect(logoIcon({ name: 'Wildflower Honey' })).toBe('honeycomb');
    expect(logoIcon({ name: 'Copper Kettle Chili' })).toBe('flame');
    expect(logoIcon({ name: 'Meadowlark Bakery' })).toBe('loaf');
    expect(logoIcon(HOUSE_SPONSOR)).toBe('moon');
    for (const s of SPONSOR_POOL) expect(ICONS[logoIcon(s)]).toMatch(/^M/);
  });

  it('gives every driver in every series a logo, the same one every time', () => {
    for (const series of LADDER)
      for (const d of series.drivers) {
        const icon = logoIcon(d.sponsor);
        expect(ICONS[icon]).toBeTruthy();
        expect(logoIcon(d.sponsor)).toBe(icon);
      }
  });

  it('writes each sponsor name on its own color so it reads (4.5:1)', () => {
    for (const s of [...SPONSOR_POOL, HOUSE_SPONSOR]) {
      const ink = nameInk(s, color.ink, color.inkOnAccent);
      expect(contrast(ink, s.primary), s.name).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the sponsor paints the car', () => {
  it('starts a career with the house sponsor and paints the car from the signed deal', () => {
    const c = newCareer(3, 'pro', 'short');
    expect(c.sponsor.sponsor.name).toBe(HOUSE_SPONSOR.name);
    const honey = SPONSOR_POOL.find((s) => s.name === 'Wildflower Honey');
    if (!honey) throw new Error('missing');
    setPlayerCar(honey, '77');
    expect(PLAYER.sponsor.primary).toBe(honey.primary);
    expect(PLAYER.sponsor.pattern).toBe('twin');
    expect(carNumber(PLAYER.number)).toBe('77');
  });

  it('reads a saved deal with the current art', () => {
    const old = {
      name: 'Wildflower Honey',
      primary: '#000000',
      secondary: '#111111',
      mark: 'bars' as const,
    };
    expect(sponsorLook(old).primary).toBe('#ffb000');
    const unknown = { ...old, name: 'Gone Sponsor' };
    expect(sponsorLook(unknown)).toBe(unknown);
  });
});

describe('car number', () => {
  it('reads a saved number, or the one from an old paint scheme', () => {
    expect(readCarNumber('7')).toBe('7');
    expect(readCarNumber('123')).toBe('88');
    expect(readCarNumber(undefined, { number: '41', body: '#e8332a' })).toBe('41');
    expect(readCarNumber(undefined, null)).toBe('88');
  });

  it('keeps the number from an old save of the paint shop', () => {
    const mem = new Map<string, string>([
      [SETTINGS_KEY, JSON.stringify({ paint: { number: '12' } })],
    ]);
    const store = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadSettings(store as unknown as Storage).number).toBe('12');
  });

  it('steps numbers round 0 to 99 and skips numbers other drivers run', () => {
    expect(stepNumber('98', 1, new Set())).toBe('99');
    expect(stepNumber('99', 1, new Set())).toBe('0');
    expect(stepNumber('2', 1, new Set(['3', '4']))).toBe('5');
    const free = stepNumber('0', 1, takenNumbers());
    setPlayerCar(HOUSE_SPONSOR, free);
    expect(carNumber(PLAYER.number)).toBe(free);
  });

  it('shows 88 when a driver in the series runs the picked number', () => {
    const taken = DRIVERS[0]?.number ?? '3';
    setPlayerCar(HOUSE_SPONSOR, taken);
    expect(carNumber(PLAYER.number)).toBe('88');
    expect(driverByNumber(PLAYER.number)).toBe(PLAYER);
  });
});
