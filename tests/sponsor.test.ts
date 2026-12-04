import { describe, expect, it } from 'vitest';
import {
  firstDeal,
  goalMet,
  goalText,
  raceGoal,
  sponsorOffers,
  sponsorPay,
  SPONSOR_POOL,
  type GoalResult,
} from '../src/career/sponsor';

const result = (over: Partial<GoalResult> = {}): GoalResult => ({
  position: 8,
  lapsLed: 0,
  contacts: 2,
  passes: 6,
  out: false,
  ...over,
});

describe('sponsors', () => {
  it('sets the same goal for the same round, a mix across a season', () => {
    const deal = firstDeal();
    expect(raceGoal(deal, 5, 3, 12, 24)).toEqual(raceGoal(deal, 5, 3, 12, 24));
    const kinds = new Set<string>();
    for (let r = 1; r <= 40; r++) kinds.add(raceGoal(deal, 5, r, 12, 24).kind);
    expect(kinds).toEqual(new Set(['finish', 'led', 'clean', 'passes']));
  });

  it('asks for a finish a bit better than expected, and pays more for harder ones', () => {
    const deal = firstDeal();
    for (let r = 1; r <= 60; r++) {
      const g = raceGoal(deal, 11, r, 12, 24);
      if (g.kind !== 'finish') continue;
      expect(g.target).toBe(10);
      expect(g.bonus).toBe(deal.bonus);
    }
    for (let r = 1; r <= 60; r++) {
      const g = raceGoal(deal, 11, r, 1, 24);
      if (g.kind === 'finish') expect(g.target).toBe(1);
      if (g.kind === 'finish') expect(g.bonus).toBe(deal.bonus * 2);
    }
  });

  it('checks each kind of goal', () => {
    const b = 1000;
    expect(goalMet({ kind: 'finish', target: 10, bonus: b }, result())).toBe(true);
    expect(goalMet({ kind: 'finish', target: 5, bonus: b }, result())).toBe(false);
    expect(goalMet({ kind: 'led', target: 1, bonus: b }, result({ lapsLed: 2 }))).toBe(true);
    expect(goalMet({ kind: 'clean', target: 0, bonus: b }, result())).toBe(false);
    expect(goalMet({ kind: 'clean', target: 0, bonus: b }, result({ contacts: 0 }))).toBe(true);
    expect(goalMet({ kind: 'passes', target: 5, bonus: b }, result())).toBe(true);
    expect(goalMet({ kind: 'finish', target: 10, bonus: b }, result({ out: true }))).toBe(false);
    const deal = firstDeal();
    expect(sponsorPay(deal, { kind: 'led', target: 1, bonus: b }, result())).toBe(deal.perRace);
    expect(sponsorPay(deal, { kind: 'finish', target: 10, bonus: b }, result())).toBe(
      deal.perRace + b,
    );
    expect(goalText({ kind: 'finish', target: 1, bonus: b })).toBe('Win the race');
    expect(goalText({ kind: 'passes', target: 8, bonus: b })).toBe('Make 8 passes');
  });

  it('makes richer offers to a more appealing driver', () => {
    const low = sponsorOffers(3, 2, 0.1);
    const high = sponsorOffers(3, 2, 0.9);
    expect(low).toHaveLength(3);
    expect(new Set(low.map((d) => d.sponsor.name)).size).toBe(3);
    const avg = (ds: typeof low) => ds.reduce((a, d) => a + d.perRace, 0) / ds.length;
    expect(avg(high)).toBeGreaterThan(avg(low) * 2);
    for (const d of high) expect(SPONSOR_POOL).toContain(d.sponsor);
  });
});
