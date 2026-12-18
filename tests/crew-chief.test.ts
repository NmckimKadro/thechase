import { describe, expect, it } from 'vitest';
import {
  boostedRatings,
  chiefLook,
  CREW_CHIEF,
  starterChief,
  chiefGrowth,
  chiefSetup,
  chiefTip,
  crewChiefMarket,
  salaryFor,
  SPECIALTIES,
  type CrewChief,
} from '../src/career/crew-chief';
import { newDriver } from '../src/career/driver';
import { NEUTRAL_CAR } from '../src/sim';

const chief = (stars: number, specialty: CrewChief['specialty'] = 'short'): CrewChief => ({
  id: 'c',
  name: 'Test Chief',
  stars,
  specialty,
  salary: salaryFor(stars),
  age: 45,
});

describe('crew chiefs', () => {
  it('offers the same seeded market for the same career and year', () => {
    const a = crewChiefMarket(7, 2);
    expect(a).toEqual(crewChiefMarket(7, 2));
    expect(a).toHaveLength(4);
    expect(new Set(a.map((c) => c.name)).size).toBe(4);
    for (const c of a) {
      expect(c.stars).toBeGreaterThanOrEqual(1);
      expect(c.stars).toBeLessThanOrEqual(3.5);
      expect(c.stars * 2).toBe(Math.round(c.stars * 2));
      expect(c.salary).toBe(salaryFor(c.stars));
    }
    expect(crewChiefMarket(7, 3)).not.toEqual(a);
  });

  it('costs more for more stars', () => {
    expect(salaryFor(5)).toBeGreaterThan(salaryFor(3));
    expect(salaryFor(1)).toBe(8);
    // A season in the Premier Series (pay 4) costs four times the regional tour's.
    expect(salaryFor(5, 4)).toBe(800);
  });

  it('boosts the specialty rating, speeds up its growth, and adds a little speed', () => {
    const r = newDriver(2).ratings;
    // 58 (two stars); a 5-star chief adds a star (12 points), a 2-star one half a star.
    expect(boostedRatings(r, chief(5)).short).toBe(70);
    expect(boostedRatings(r, chief(2)).short).toBe(64);
    expect(boostedRatings(r, chief(5)).drafting).toBe(58);
    expect(boostedRatings(newDriver(5).ratings, chief(5)).short).toBe(100);
    expect(boostedRatings(r, null)).toBe(r);
    expect(chiefGrowth({ short: 0.5, drafting: 0.2 }, chief(4)).short).toBeCloseTo(0.8);
    expect(chiefGrowth({ short: -0.5 }, chief(4)).short).toBe(-0.5);
    expect(chiefSetup(chief(5)).speed).toBeGreaterThan(1);
    expect(chiefSetup(null)).toEqual(NEUTRAL_CAR);
  });

  it('has a plain tip for every specialty and track', () => {
    for (const s of SPECIALTIES) {
      for (const k of ['short', 'intermediate', 'superspeedway'] as const) {
        const tip = chiefTip(chief(3, s), k);
        expect(tip.length).toBeGreaterThan(10);
        expect(tip.length).toBeLessThan(90);
      }
    }
  });
});

describe('starter chief and staff hires', () => {
  it('every career starts with a free half-star chief', async () => {
    const { newCareer, chiefOf } = await import('../src/career/career');
    const c = newCareer(7, 'pro', 'short');
    expect(c.chief?.stars).toBe(0.5);
    expect(c.chief?.salary).toBe(0);
    // Old saves without one get the same starter.
    expect(chiefOf({ ...c, chief: null })).toEqual(starterChief(7));
  });

  it('refresh draws a new list and costs Chase Cash', async () => {
    const { newCareer, refreshHires } = await import('../src/career/career');
    const { chiefMarket } = await import('../src/ui/hub');
    const c = { ...newCareer(7, 'pro', 'short'), money: 10 };
    const r = refreshHires(c);
    expect(r?.money).toBe(10 - CREW_CHIEF.refreshCost);
    expect(chiefMarket(r ?? c).map((x) => x.name)).not.toEqual(chiefMarket(c).map((x) => x.name));
    expect(refreshHires({ ...c, money: 0 })).toBeNull();
  });

  it('chief portraits are stable per name', () => {
    const a = starterChief(3);
    expect(chiefLook(a)).toEqual(chiefLook({ ...a }));
    expect(chiefLook(a).face).toBeGreaterThanOrEqual(0);
  });
});
