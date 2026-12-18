import { describe, expect, it } from 'vitest';
import {
  afterRace,
  appeal,
  coldCost,
  FANS,
  hotBonus,
  newFans,
  nextStreak,
  rivalNumbers,
  STREAK,
} from '../src/career/fans';
import type { RaceResult } from '../src/sim';
import { fieldConfig, resultAt, runFor } from '../src/chase/plan';
import { trackById } from '../src/data/tracks';

const config = fieldConfig({
  seed: 1004,
  difficulty: 'pro',
  fieldSize: 10,
  laps: 2,
  playerSlot: 0,
  track: trackById('lone-pine'),
});

/** A finished race in 5th, with the stats set by hand. */
function race(over: Partial<RaceResult['stats']> = {}): RaceResult {
  return resultAt(config, 5, { stats: over });
}

describe('fans, rep and rivals', () => {
  it('grows fans more for a clean race', () => {
    const clean = afterRace(newFans(), race());
    const dirty = afterRace(newFans(), race({ contacts: 1, hits: ['3'] }));
    expect(clean.fans).toBeGreaterThan(dirty.fans);
    expect(clean.rep).toBe(FANS.repClean);
    expect(clean.state.fans).toBe(FANS.startFans + clean.fans);
  });

  it('makes a rival of a car you wreck, or hit three times, and it cools off', () => {
    const r = race({ contacts: 4, wrecked: ['2'], hits: ['2', '5', '5', '5'] });
    const res = afterRace(newFans(), r);
    expect(new Set(res.newRivals)).toEqual(new Set(['2', '5']));
    expect(res.rep).toBe(FANS.repWreck + 2 * FANS.repContact);
    let state = res.state;
    for (let i = 0; i < FANS.rivalRaces - 1; i++) state = afterRace(state, race()).state;
    expect(rivalNumbers(state)).toHaveLength(2);
    state = afterRace(state, race()).state;
    expect(rivalNumbers(state)).toHaveLength(0);
  });

  it('starts rivals in the race racing you hard', () => {
    const num = config.aiNumbers[2] ?? '';
    const run = runFor({ ...config, rivals: [num] });
    expect(run.entries.find((e) => e.num === num)?.style).toBe('aggressive');
    expect(run.entries.filter((e) => e.style === 'aggressive').length).toBeLessThanOrEqual(
      runFor(config).entries.filter((e) => e.style === 'aggressive').length + 1,
    );
  });

  it('rates appeal from fans, rep and stars', () => {
    expect(appeal(newFans(), 0.5)).toBeLessThan(0.2);
    expect(appeal({ fans: 200_000, rep: 100, rivals: [], streak: 0 }, 5)).toBe(1);
  });

  it('counts top 10s and wrecks in a row, and anything else resets', () => {
    expect(nextStreak(0, true, false)).toBe(1);
    expect(nextStreak(2, true, false)).toBe(3);
    expect(nextStreak(3, false, false)).toBe(0);
    expect(nextStreak(4, true, true)).toBe(-1);
    expect(nextStreak(-1, false, true)).toBe(-2);
    expect(nextStreak(-3, true, false)).toBe(1);
  });

  it('pays a hot streak more fans and takes them for a wreck run', () => {
    expect(hotBonus(STREAK.hotFrom - 1)).toBe(0);
    expect(hotBonus(STREAK.hotFrom)).toBe(STREAK.hotShare);
    expect(hotBonus(50)).toBe(STREAK.hotMax);
    expect(coldCost(-(STREAK.coldFrom - 1))).toBe(0);
    expect(coldCost(-STREAK.coldFrom)).toBe(STREAK.coldFans);
    expect(coldCost(-50)).toBe(STREAK.coldMax);
    // A 10-car field: the bot's finish is a top 10.
    const r = race();
    const cool = afterRace({ ...newFans(), streak: 0 }, r);
    const hot = afterRace({ ...newFans(), streak: STREAK.hotFrom - 1 }, r);
    expect(cool.state.streak).toBe(1);
    expect(hot.state.streak).toBe(STREAK.hotFrom);
    expect(hot.streakFans).toBeGreaterThan(0);
    expect(hot.fans).toBeGreaterThan(cool.fans);
    const wreck = race({ wrecked: ['2'] });
    const run = afterRace({ ...newFans(), streak: -1 }, wreck);
    expect(run.state.streak).toBe(-2);
    expect(run.streakFans).toBe(-STREAK.coldFans);
  });
});
