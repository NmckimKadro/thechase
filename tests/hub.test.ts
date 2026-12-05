import { describe, expect, it } from 'vitest';
import { finishRace, newCareer, raceSetup, type Career } from '../src/career/career';
import { runBotRace } from '../src/sim';
import {
  chiefMarket,
  costsLine,
  hubHeader,
  nameOf,
  nextRaceView,
  offSeason,
  ratingRows,
  shopLine,
  shopRows,
  sponsorMarket,
  standingsRows,
} from '../src/ui/hub';
import { PLAYER } from '../src/data/roster';

function afterOneRace(): Career {
  const career = newCareer(11, 'pro', 'short');
  const setup = raceSetup(career);
  if (!setup) throw new Error('no race');
  const bot = runBotRace(setup.config, 600);
  return finishRace(career, bot.race, setup.goal).career;
}

describe('career hub', () => {
  it('heads with the series, the round and the bank', () => {
    const c = newCareer(1, 'pro', 'short');
    const head = hubHeader(c);
    expect(head.title).toBe('Regional Stock Car Tour, season 1');
    expect(head.sub).toBe('Round 1 of 11. $50,000 in the bank.');
  });

  it('describes the next race in plain words', () => {
    const c = newCareer(1, 'pro', 'medium');
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race');
    const v = nextRaceView(c, setup);
    expect(v.detail).toMatch(
      /^(Short track|Intermediate|Superspeedway), [\d.]+ mi\. \d+ laps, about 10 minutes\.$/,
    );
    expect(v.grid).toMatch(/^You start \d+(st|nd|rd|th) of 24\.$/);
    expect(v.tip).toBeNull();
    expect(v.rivals).toBeNull();
  });

  it('lists the standings with you in them, even from the back', () => {
    const c = afterOneRace();
    const rows = standingsRows(c, 3);
    expect(rows.slice(0, 3).map((r) => r.pos)).toEqual([1, 2, 3]);
    const me = rows.find((r) => r.me);
    expect(me?.name).toBe('You');
    expect(me?.points).toBeGreaterThan(0);
    expect(hubHeader(c).sub).toMatch(/^Round 2 of 11, \d+(st|nd|rd|th) in points\./);
  }, 30_000);

  it('prices each shop and only lets you buy what you can afford', () => {
    const c = newCareer(1, 'pro', 'short');
    const rows = shopRows(c);
    expect(rows).toHaveLength(4);
    for (const r of rows) expect(r.canBuy).toBe(r.cost !== null && r.cost <= c.money);
    const broke = shopRows({ ...c, money: 0 });
    expect(broke.every((r) => !r.canBuy)).toBe(true);
  });

  it('says what the shops cost to run, and what came out of a race', () => {
    const c = newCareer(1, 'pro', 'short');
    expect(shopLine(c)).toMatch(/^Shops up to level 5 cost nothing to run\./);
    const big = {
      ...c,
      shop: { ...c.shop, facilities: { engine: 8, chassis: 6, body: 5, fanZone: 5 } },
    };
    expect(shopLine(big)).toMatch(/^Running the shops costs \$2,000 a race\./);
    expect(costsLine({ salary: 0, bills: 0 })).toBe('Prize money');
    expect(costsLine({ salary: 500, bills: 0 })).toBe('Crew chief $500');
    expect(costsLine({ salary: 0, bills: 2000 })).toBe('Shop bills $2,000');
    expect(costsLine({ salary: 500, bills: 2000 })).toBe('Costs $2,500');
  });

  it('shows seven ratings and opens the market only before the first race', () => {
    const c = newCareer(1, 'pro', 'short');
    expect(ratingRows(c)).toHaveLength(7);
    expect(offSeason(c)).toBe(true);
    expect(chiefMarket(c)).toHaveLength(4);
    expect(sponsorMarket(c).length).toBeGreaterThan(0);
    expect(offSeason(afterOneRace())).toBe(false);
  }, 30_000);

  it('names drivers by car number', () => {
    expect(nameOf(PLAYER.number)).toBe('You');
    expect(nameOf('nope')).toBe('#nope');
  });
});
