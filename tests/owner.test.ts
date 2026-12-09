import { describe, expect, it } from 'vitest';
import { ratingFor } from '../src/career/driver';
import { LET_GO } from '../src/career/contracts';
import {
  careerBoard,
  careerOffers,
  careerVerdict,
  closeSeason,
  newCareer,
  ownerOf,
  type Career,
} from '../src/career/career';
import { goalWords, ownerGoal, ownerLine, ownerVerdict } from '../src/career/owner';
import { addResult, newSeason } from '../src/career/season';
import { migrateCareer } from '../src/game/career-save';
import { PLAYER } from '../src/data/roster';
import { REGIONAL_TOUR, seriesDrivers, type Series } from '../src/data/tour';
import { offersLine } from '../src/ui/teams';

function seasonAt(series: Series, pos: number) {
  const others = seriesDrivers(series).map((d) => d.number);
  let season = newSeason(series, 1);
  for (let r = 0; r < series.schedule.length; r++) {
    const order = [...others];
    order.splice(pos - 1, 0, PLAYER.number);
    season = addResult(series, season, order, [order[0] ?? '']);
  }
  return season;
}

function careerAt(pos: number, stars = 2, base: Career = newCareer(3, 'pro', 'short')): Career {
  const ratings = Object.fromEntries(
    Object.keys(base.driver.ratings).map((k) => [k, ratingFor(stars)]),
  ) as Career['driver']['ratings'];
  return {
    ...base,
    driver: { ...base.driver, ratings },
    season: seasonAt(REGIONAL_TOUR, pos),
  };
}

describe('owner goals', () => {
  it('better teams ask for more, in round numbers inside the field', () => {
    expect(ownerGoal(40, 1)).toBe(35);
    expect(ownerGoal(40, 3)).toBe(20);
    expect(ownerGoal(40, 5)).toBe(5);
    expect(ownerGoal(24, 1)).toBe(20);
    for (const field of [24, 34, 38, 40]) {
      let last = Infinity;
      for (let s = 1; s <= 5; s += 0.5) {
        const g = ownerGoal(field, s);
        expect(g).toBeLessThan(field);
        expect(g).toBeLessThanOrEqual(last);
        last = g;
      }
    }
  });

  it('a new career has its starter team’s goal', () => {
    const c = newCareer(3, 'pro', 'short');
    expect(c.owner).toEqual({ goal: 20, misses: 0 });
    expect(goalWords(20)).toBe('Top 20 in points');
  });

  it('two misses in a row get you let go', () => {
    expect(ownerVerdict({ goal: 10, misses: 0 }, 10)).toMatchObject({ met: true, letGo: false });
    expect(ownerVerdict({ goal: 10, misses: 0 }, 11)).toMatchObject({ misses: 1, letGo: false });
    expect(ownerVerdict({ goal: 10, misses: 1 }, 11)).toMatchObject({ misses: 2, letGo: true });
    expect(ownerVerdict({ goal: 10, misses: 1 }, 3)).toMatchObject({ misses: 0, letGo: false });
  });

  it('says where you stand and warns after a miss', () => {
    expect(ownerLine({ goal: 15, misses: 0 }, 0)).toBe('Top 15 in points.');
    expect(ownerLine({ goal: 15, misses: 0 }, 11)).toContain('11th, on track');
    expect(ownerLine({ goal: 15, misses: 1 }, 18)).toContain('miss again');
    expect(ownerLine({ goal: 15, misses: 1 }, 18, true)).toContain('let you go');
  });

  it('a miss carries over with the same team and a met goal clears it', () => {
    const missed = closeSeason(careerAt(23)).career;
    expect(missed.owner?.misses).toBe(1);
    expect(missed.contract.teamId).toBe(newCareer(3, 'pro', 'short').contract.teamId);
    const met = closeSeason(careerAt(5, 2, missed)).career;
    expect(met.owner?.misses).toBe(0);
  });

  it('let go: your team won’t re-sign you, and another team gives you a seat', () => {
    const once = closeSeason(careerAt(23)).career;
    const twice = careerAt(23, 1, once);
    expect(careerVerdict(twice).letGo).toBe(true);
    const board = careerBoard(twice);
    const mine = board.find((r) => r.teamId === twice.contract.teamId);
    expect(mine?.state).toBe('locked');
    expect(mine?.reason).toBe(LET_GO);
    const offers = careerOffers(twice);
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.state === 'wants')).toBe(true);
    expect(offersLine(board)).toMatch(/^Your team let you go/);
    const { career: next, report } = closeSeason(twice);
    expect(report.owner.letGo).toBe(true);
    expect(next.contract.teamId).not.toBe(twice.contract.teamId);
    expect(next.owner?.misses).toBe(0);
  });

  it('let go ends a contract with seasons left', () => {
    const once = closeSeason(careerAt(23)).career;
    const twice = careerAt(23, 1, {
      ...once,
      contract: { ...once.contract, seasons: 3 },
    });
    const mine = careerBoard(twice).find((r) => r.teamId === twice.contract.teamId);
    expect(mine?.state).toBe('locked');
  });

  it('older saves without a goal work it out', () => {
    const c = newCareer(3, 'pro', 'short');
    const old = { ...c } as Partial<Career>;
    delete old.owner;
    const loaded = migrateCareer(JSON.parse(JSON.stringify(old)));
    expect(loaded).not.toBeNull();
    if (!loaded) return;
    expect(ownerOf(loaded)).toEqual({ goal: 20, misses: 0 });
  });
});
