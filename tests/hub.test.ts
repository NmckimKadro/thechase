import { describe, expect, it } from 'vitest';
import { finishRace, newCareer, raceSetup, type Career } from '../src/career/career';
import { runBotRace } from '../src/sim';
import {
  chiefMarket,
  costsLine,
  footNav,
  nameOf,
  nextRaceView,
  offSeason,
  pickedSeason,
  ratingRows,
  shopLine,
  shopRows,
  sponsorMarket,
  standingsRows,
  standingsSummary,
} from '../src/ui/hub';
import { PLAYER } from '../src/data/roster';
import { LADDER } from '../src/data/ladder';

function afterOneRace(): Career {
  const career = newCareer(11, 'pro', 'short');
  const setup = raceSetup(career);
  if (!setup) throw new Error('no race');
  const bot = runBotRace(setup.config, 600);
  return finishRace(career, bot.race, setup.goal).career;
}

describe('career hub', () => {
  it('describes the next race in plain words', () => {
    const c = newCareer(1, 'pro', 'medium');
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race');
    const v = nextRaceView(c, setup);
    expect(v.detail).toMatch(/^(Short track|Intermediate|Superspeedway), [\d.]+ mi\. \d+ laps\.$/);
    expect(v.grid).toMatch(/^You start \d+(st|nd|rd|th) of 24\.$/);
    expect(v.tip).toMatch(/\.$/); // the starter chief has tips too
    expect(v.rivals).toBeNull();
  });

  it('lists the standings with you in them, even from the back', () => {
    const c = afterOneRace();
    const rows = standingsRows(c, 3);
    expect(rows.slice(0, 3).map((r) => r.pos)).toEqual([1, 2, 3]);
    const me = rows.find((r) => r.me);
    expect(me?.name).toBe('You');
    expect(me?.points).toBeGreaterThan(0);
  }, 30_000);

  it('lists the whole field with points behind, wins, top 5s and top 10s', () => {
    const c = afterOneRace();
    const rows = standingsRows(c);
    expect(rows.length).toBe(c.season.results[0]?.order.length);
    expect(rows[0]?.behind).toBe(0);
    for (const r of rows) {
      expect(r.behind).toBe((rows[0]?.points ?? 0) - r.points);
      expect(r.top10).toBeGreaterThanOrEqual(r.top5);
      expect(r.top5).toBeGreaterThanOrEqual(r.wins);
      expect(r.stars).toBeGreaterThanOrEqual(0.5);
      expect(r.stars * 2).toBe(Math.round(r.stars * 2));
    }
    expect(rows.filter((r) => r.wins === 1)).toHaveLength(1);
    expect(rows.filter((r) => r.top10 === 1)).toHaveLength(10);
    const summary = standingsSummary(c);
    expect(summary.map((t) => t.label)).toEqual(['Your spot', 'Behind', 'Leader', 'Races left']);
    expect(summary[3]?.value).toBe('10');
  }, 30_000);

  it('shows the field at zero before the first race', () => {
    const c = newCareer(1, 'pro', 'short');
    const rows = standingsRows(c);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.every((r) => r.pos === null && r.points === 0)).toBe(true);
    expect(rows.some((r) => r.me)).toBe(true);
  });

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
    expect(shopLine(big)).toMatch(/^Running the shops costs 2 CC a race\./);
    expect(costsLine({ salary: 0, bills: 0 })).toBe('Prize money');
    expect(costsLine({ salary: 1, bills: 0 })).toBe('Crew chief 1 CC');
    expect(costsLine({ salary: 0, bills: 2 })).toBe('Shop bills 2 CC');
    expect(costsLine({ salary: 1, bills: 2 })).toBe('Costs 3 CC');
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

describe('standings by series and week', () => {
  it('links the other main screens from the bottom row', () => {
    expect(footNav('standings').map((n) => n.id)).toEqual([
      'schedule',
      'garage',
      'office',
      'deals',
      'record',
    ]);
    expect(footNav('staff').map((n) => n.id)).not.toContain('office');
    expect(footNav('teams')).toEqual([]);
  });

  it('looks back a week and across to another series', () => {
    const c = afterOneRace();
    expect(pickedSeason(c, { round: 0 }).season.results).toHaveLength(0);
    expect(standingsRows(c, Infinity, { round: 0 }).every((r) => r.points === 0)).toBe(true);
    const premier = LADDER[LADDER.length - 1];
    if (!premier) throw new Error('no ladder');
    const other = pickedSeason(c, { series: premier });
    expect(other.mine).toBe(false);
    const rows = standingsRows(c, Infinity, { series: premier });
    expect(rows.some((r) => r.me)).toBe(false);
    expect(standingsSummary(c, { series: premier })[0]?.label).toBe('Leader');
  }, 30_000);
});
