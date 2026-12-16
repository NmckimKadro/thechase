import { describe, expect, it } from 'vitest';
import { closeSeason, newCareer, seriesOf, type Career } from '../src/career/career';
import { driverBio } from '../src/career/profile';
import { simulateRace } from '../src/career/schedule';
import { announced, rosterSeries, SILLY, sillySeason } from '../src/career/silly-season';
import { moveNews, nextSeasonLine } from '../src/career/silly-news';
import { storylines } from '../src/career/storylines';
import { LADDER } from '../src/data/ladder';
import { PLAYER } from '../src/data/roster';
import { seriesDrivers, teamOf } from '../src/data/tour';

/** The career with `rounds` races run (all of them by default), you 13th every time. */
function run(c: Career, rounds = Infinity): Career {
  const s = seriesOf(c);
  const results = s.schedule.slice(0, rounds).map((r) => {
    const res = simulateRace(s, r, c.seed, c.year);
    res.order.splice(12, 0, PLAYER.number);
    return res;
  });
  return { ...c, season: { ...c.season, results } };
}

function careers(seasons: number, seed = 11): Career[] {
  const out: Career[] = [];
  let c = newCareer(seed, 'pro', 'short');
  for (let y = 0; y < seasons; y++) {
    c = run(c);
    out.push(c);
    c = closeSeason(c).career;
  }
  out.push(c);
  return out;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

describe('silly season', () => {
  const years = careers(8);

  it('waits for the cut weekend, then announces a few moves a week', () => {
    const c = newCareer(3, 'pro', 'short');
    const series = seriesOf(c);
    const before = series.schedule.filter((r) => r.weekend <= SILLY.cut).length;
    expect(sillySeason(run(c, before - 1))).toBeNull();
    const after = run(c, before);
    const moves = sillySeason(after) ?? [];
    expect(moves.length).toBeGreaterThan(10);
    expect(announced(after).length).toBeLessThan(moves.length);
    expect(announced(run(c)).length).toBe(moves.length);
  });

  it('is the same every time for the same career', () => {
    const c = years[0] as Career;
    expect(JSON.stringify(sillySeason({ ...c }))).toBe(JSON.stringify(sillySeason(c)));
  });

  it('keeps every seat filled, everyone in one car', () => {
    for (const c of years.slice(1)) {
      const keys = new Set<string>();
      for (const s of LADDER) {
        const seats = c.roster?.seats[s.id] ?? {};
        expect(Object.keys(seats).sort()).toEqual(
          seriesDrivers(s)
            .map((d) => d.number)
            .sort(),
        );
        for (const p of Object.values(seats)) {
          expect(keys.has(p.key)).toBe(false);
          keys.add(p.key);
        }
      }
    }
  });

  it('moves drivers every way: retire, new rides, up, down and rookies', () => {
    const kinds = new Set(years.flatMap((c) => (sillySeason(c) ?? []).map((m) => m.kind)));
    for (const k of ['retire', 'ride', 'up', 'down', 'rookie']) expect(kinds).toContain(k);
    for (const c of years.slice(0, -1))
      for (const m of sillySeason(c) ?? []) {
        const n = moveNews(m);
        expect(n.title.length).toBeGreaterThan(5);
        expect(n.text).not.toMatch(/undefined|NaN/);
      }
  });

  it('keeps each series near its star range', () => {
    const range: Record<string, [number, number]> = {
      regional: [1.8, 2.8],
      truck: [2.3, 3.3],
      national: [2.8, 3.8],
      premier: [3.5, 4.6],
    };
    for (const c of years.slice(1))
      for (const s of LADDER) {
        const stars = avg(Object.values(c.roster?.seats[s.id] ?? {}).map((p) => p.rating));
        const [lo, hi] = range[s.id] ?? [0, 5];
        expect(stars, `${s.id} year ${c.year}`).toBeGreaterThanOrEqual(lo);
        expect(stars, `${s.id} year ${c.year}`).toBeLessThanOrEqual(hi);
      }
  });

  it('keeps drivers with their make, apart from the odd switch', () => {
    const make = (at: { series: string; num: string }) => {
      const s = LADDER.find((x) => x.id === at.series);
      return s ? teamOf(s, at.num)?.make : undefined;
    };
    let same = 0;
    let all = 0;
    for (const c of years.slice(0, -1))
      for (const m of sillySeason(c) ?? []) {
        if (!m.from || !m.to) continue;
        all++;
        if (make(m.from) === make(m.to)) same++;
      }
    expect(same / all).toBeGreaterThan(0.8);
  });

  it('lets a driver keep who they are in a new car', () => {
    const before = years[0] as Career;
    const after = years[1] as Career;
    const ride = (after.roster?.moves ?? []).find((m) => m.kind !== 'rookie' && m.from && m.to);
    expect(ride).toBeDefined();
    if (!ride?.from || !ride.to) return;
    const was = LADDER.find((s) => s.id === ride.from?.series);
    const now = LADDER.find((s) => s.id === ride.to?.series);
    if (!was || !now) return;
    const a = rosterSeries(before, was).drivers.find((d) => d.number === ride.from?.num);
    const b = rosterSeries(after, now).drivers.find((d) => d.number === ride.to?.num);
    if (!a || !b) throw new Error('driver missing');
    expect(b.first).toBe(a.first);
    expect(b.last).toBe(a.last);
    const bioA = driverBio(was, a);
    const bioB = driverBio(now, b);
    expect(bioB.hometown).toBe(bioA.hometown);
    expect(bioB.age).toBe(bioA.age + 1);
    // The car keeps its paint.
    expect(b.sponsor).toBe(now.drivers.find((d) => d.number === ride.to?.num)?.sponsor);
  });

  it('tells you in the headlines and on profiles', () => {
    const c = years[0] as Career;
    const news = announced(c).find((m) => m.from?.series === c.seriesId);
    expect(news).toBeDefined();
    if (news?.from) expect(nextSeasonLine(c, c.seriesId, news.from.num)).not.toBe('');
    const next = years[1] as Career;
    const titles = storylines(next).map((s) => s.title);
    expect(titles.length).toBeGreaterThan(1);
  });
});
