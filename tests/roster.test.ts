import { describe, expect, it } from 'vitest';
import { DRIVERS, PLAYER } from '../src/data/roster';

describe('roster', () => {
  it('has enough drivers for a 40-car field', () => {
    expect(DRIVERS.length).toBeGreaterThanOrEqual(39);
  });
  it('has unique numbers, names and sponsors, none clashing with the player', () => {
    const nums = DRIVERS.map((d) => d.number);
    expect(new Set(nums).size).toBe(nums.length);
    expect(nums).not.toContain(PLAYER.number);
    expect(new Set(DRIVERS.map((d) => d.last)).size).toBe(DRIVERS.length);
    expect(new Set(DRIVERS.map((d) => d.sponsor.name)).size).toBe(DRIVERS.length);
  });
  it('uses #rrggbb colors', () => {
    for (const d of DRIVERS) {
      expect(d.sponsor.primary).toMatch(/^#[0-9a-f]{6}$/);
      expect(d.sponsor.secondary).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
