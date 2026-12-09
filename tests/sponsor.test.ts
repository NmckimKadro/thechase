import { describe, expect, it } from 'vitest';
import {
  firstDeal,
  goalMet,
  goalSpot,
  goalText,
  raceGoals,
  sponsorOffers,
  sponsorPay,
  SPONSOR_POOL,
  type SponsorDeal,
} from '../src/career/sponsor';

const deal = (over: Partial<SponsorDeal> = {}): SponsorDeal => ({
  ...firstDeal(),
  bonus: 5,
  level: 0,
  ...over,
});

describe('sponsor goals', () => {
  it('asks Easy, Regular and Hard finishes from the grid spot, harder paying more', () => {
    const g = raceGoals(deal(), 12, 24);
    expect(g.easy.target).toBe(15);
    expect(g.regular.target).toBe(9);
    expect(g.hard.target).toBe(5);
    expect(g.easy.bonus).toBe(2);
    expect(g.regular.bonus).toBe(5);
    expect(g.hard.bonus).toBe(10);
  });

  it('sets harder goals for a bigger sponsor', () => {
    const small = raceGoals(deal({ level: 0 }), 12, 24);
    const big = raceGoals(deal({ level: 1 }), 12, 24);
    expect(big.easy.target).toBeLessThan(small.easy.target);
    expect(big.regular.target).toBeLessThan(small.regular.target);
    expect(big.hard.target).toBeLessThan(small.hard.target);
  });

  it('keeps three different goals in order and inside the field, down to a win', () => {
    for (let spot = 1; spot <= 40; spot++) {
      for (const level of [0, 0.5, 1]) {
        const g = raceGoals(deal({ level }), spot, 40);
        expect(g.hard.target).toBeGreaterThanOrEqual(1);
        expect(g.easy.target).toBeLessThanOrEqual(40);
        expect(g.hard.target).toBeLessThan(g.regular.target);
        expect(g.regular.target).toBeLessThan(g.easy.target);
      }
    }
    const pole = raceGoals(deal({ level: 1 }), 1, 40);
    expect(pole.hard.target).toBe(1);
    // Starting 2nd: one goal asks for the win, not two.
    const second = raceGoals(deal({ level: 0.3 }), 2, 40);
    expect([second.hard.target, second.regular.target]).toEqual([1, 2]);
  });

  it('pays only when the goal is met', () => {
    const goal = { level: 'regular' as const, target: 10, bonus: 5 };
    expect(goalMet(goal, { position: 10, out: false })).toBe(true);
    expect(goalMet(goal, { position: 11, out: false })).toBe(false);
    expect(goalMet(goal, { position: 3, out: true })).toBe(false);
    expect(sponsorPay(goal, { position: 4, out: false })).toBe(5);
    expect(sponsorPay(goal, { position: 14, out: false })).toBe(0);
    expect(goalText({ target: 1 })).toBe('Win the race');
    expect(goalText({ target: 12 })).toBe('Finish 12th or better');
    expect(goalSpot({ target: 3 })).toBe('3rd');
    expect(goalSpot({ target: 1 })).toBe('Win');
  });

  it('makes bigger, richer offers to a more appealing driver', () => {
    const low = sponsorOffers(3, 2, 0.1);
    const high = sponsorOffers(3, 2, 0.9);
    expect(low).toHaveLength(3);
    expect(new Set(low.map((d) => d.sponsor.name)).size).toBe(3);
    const avg = (ds: typeof low, f: (d: SponsorDeal) => number) =>
      ds.reduce((a, d) => a + f(d), 0) / ds.length;
    expect(avg(high, (d) => d.bonus)).toBeGreaterThan(avg(low, (d) => d.bonus) * 2);
    expect(avg(high, (d) => d.level)).toBeGreaterThan(avg(low, (d) => d.level));
    for (const d of high) expect(SPONSOR_POOL).toContain(d.sponsor);
  });
});
