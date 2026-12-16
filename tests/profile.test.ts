import { describe, expect, it } from 'vitest';
import { newCareer, seriesOf, type Career } from '../src/career/career';
import { driverBio, driverProfile, knackLine, withYouLine } from '../src/career/profile';
import { driversToWatch, storylines } from '../src/career/storylines';
import { faceLook } from '../src/career/identity';
import { LADDER } from '../src/data/ladder';
import { PLAYER } from '../src/data/roster';

/** A career with `n` made-up results: the field in a fixed order, you in `me`. */
function withResults(n: number, order?: (round: number, nums: string[]) => string[]): Career {
  const c = newCareer(7, 'pro', 'short');
  const series = seriesOf(c);
  const field = series.drivers
    .map((d) => d.number)
    .filter((x) => x !== PLAYER.number)
    .slice(0, series.fieldSize - 1);
  const results = Array.from({ length: n }, (_, i) => {
    const nums = order ? order(i + 1, [...field]) : [...field];
    nums.splice(10, 0, PLAYER.number);
    return { round: i + 1, order: nums, led: [nums[0] ?? ''] };
  });
  return { ...c, season: { ...c.season, results } };
}

describe('driver profiles', () => {
  it('gives every driver in every series a stable profile', () => {
    for (const s of LADDER) {
      for (const d of s.drivers) {
        const a = driverBio(s, d);
        expect(driverBio(s, d)).toEqual(a);
        expect(a.age).toBeGreaterThanOrEqual(18);
        expect(a.age).toBeLessThan(60);
        expect(a.seasons).toBeGreaterThanOrEqual(1);
        expect(a.seasons).toBeLessThanOrEqual(a.age - 17);
        expect(a.hometown).toMatch(/, [A-Z]{2}$/);
        expect(a.facts[0]).not.toBe(a.facts[1]);
      }
    }
  });

  it('gives no beard to a driver with a woman’s name', () => {
    for (const s of LADDER)
      for (const d of s.drivers)
        if (['Ada', 'Mae', 'June', 'Nell', 'Reba', 'Birdie'].includes(d.first))
          expect(faceLook(driverBio(s, d).face).beard).toBe(0);
  });

  it('has no profile for your own car', () => {
    expect(driverProfile(newCareer(1, 'pro', 'short'), PLAYER.number)).toBeNull();
  });

  it('reads the season: place, wins, best, recent and head to head', () => {
    const c = withResults(4);
    const series = seriesOf(c);
    const leader = c.season.results[0]?.order[0] ?? '';
    const p = driverProfile(c, leader, series);
    expect(p?.form.place).toBe(1);
    expect(p?.form.wins).toBe(4);
    expect(p?.form.best).toBe(1);
    expect(p?.form.recent).toEqual([1, 1, 1, 1]);
    expect(p?.form.ahead).toBe(4);
    if (!p) throw new Error('no profile');
    expect(withYouLine(p.form)).toContain('They lead you 4 to 0');
    expect(knackLine(p.form)).toMatch(/^Best at .+, weakest at .+\.$/);
  });
});

describe('storylines', () => {
  it('names a favorite before the season', () => {
    const s = storylines(newCareer(3, 'pro', 'short'));
    expect(s[0]?.title).toMatch(/is the favorite$/);
    expect(driversToWatch(newCareer(3, 'pro', 'short'))).not.toHaveLength(0);
  });

  it('tells of the winner, a hot streak and the points race', () => {
    const c = withResults(4, (round, nums) => {
      // A new winner each week, the same driver second every time.
      const [a = '', b = '', c = '', ...rest] = nums;
      return round % 2 ? [a, b, c, ...rest] : [c, b, a, ...rest];
    });
    const titles = storylines(c, 9).map((s) => s.title);
    expect(titles.some((t) => /wins the /.test(t))).toBe(true);
    expect(titles.some((t) => /is on a tear$/.test(t))).toBe(true);
    expect(titles.some((t) => /leads the points$/.test(t))).toBe(true);
  });

  it('only calls a slump for a driver who raced', () => {
    const c = withResults(3);
    for (const st of storylines(c, 9))
      if (/^What's wrong/.test(st.title)) expect(st.text).not.toMatch(/finished {2}in|finished in/);
  });

  it('watches three different drivers, never you', () => {
    const w = driversToWatch(withResults(4));
    expect(w).toHaveLength(3);
    expect(new Set(w.map((x) => x.num)).size).toBe(3);
    expect(w.some((x) => x.num === PLAYER.number)).toBe(false);
  });
});
