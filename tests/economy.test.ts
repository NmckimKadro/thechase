/**
 * The career economy, measured: bot careers on Pro that race every race, buy
 * the cheapest shop upgrade they can afford while keeping a reserve, and take
 * the best ride offer. Prints money and shop levels season by season.
 * Skipped unless ECONOMY_CAREERS is set (npm run balance:economy).
 */
import { describe, expect, it } from 'vitest';
import {
  careerOffers,
  closeSeason,
  finishRace,
  newCareer,
  raceSetup,
  seriesOf,
  type Career,
} from '../src/career/career';
import { FACILITY_KEYS, upgradeCost, upgradeShop } from '../src/career/facilities';
import { seasonRank } from '../src/career/season';
import { PLAYER } from '../src/data/roster';
import { runBotRace } from '../src/sim';

const CAREERS = Number(process.env.ECONOMY_CAREERS ?? 0);
const SEASONS = Number(process.env.ECONOMY_SEASONS ?? 10);
/** The bot keeps this much in the bank before it buys anything. */
const RESERVE = 25_000;

interface SeasonLine {
  year: number;
  series: string;
  rank: number;
  income: number;
  spent: number;
  bank: number;
  shop: number;
}

function buyUpgrades(career: Career): { career: Career; spent: number } {
  let spent = 0;
  for (;;) {
    const options = FACILITY_KEYS.map((k) => ({
      k,
      cost: upgradeCost(career.shop.facilities[k]),
    })).filter((o): o is { k: (typeof FACILITY_KEYS)[number]; cost: number } => o.cost !== null);
    options.sort((a, b) => a.cost - b.cost);
    const pick = options[0];
    if (!pick || career.money - pick.cost < RESERVE) return { career, spent };
    const bought = upgradeShop(career.shop, career.money, pick.k, career.year);
    if (!bought) return { career, spent };
    spent += pick.cost;
    career = { ...career, shop: bought.shop, money: bought.money };
  }
}

function runCareer(seed: number): SeasonLine[] {
  let career = newCareer(seed, 'pro', 'short');
  const lines: SeasonLine[] = [];
  for (let s = 0; s < SEASONS; s++) {
    let income = 0;
    let spent = 0;
    for (;;) {
      const setup = raceSetup(career);
      if (!setup) break;
      const bot = runBotRace(setup.config, 900);
      const out = finishRace(career, bot.race, setup.goal);
      income += out.report.prize + out.report.sponsor - out.report.salary;
      const b = buyUpgrades(out.career);
      spent += b.spent;
      career = b.career;
    }
    const series = seriesOf(career);
    const f = career.shop.facilities;
    lines.push({
      year: career.year,
      series: series.name,
      rank: seasonRank(series, career.season, PLAYER.number),
      income,
      spent,
      bank: career.money,
      shop: (f.engine + f.chassis + f.body + f.fanZone) / 4,
    });
    const offers = careerOffers(career);
    const best = offers[0] ?? null;
    career = closeSeason(career, best).career;
  }
  return lines;
}

describe.skipIf(!CAREERS)('career economy', () => {
  it('prints money and shop levels by season', () => {
    for (let c = 1; c <= CAREERS; c++) {
      const lines = runCareer(c * 7919);
      console.log(`\nCareer ${c}`);
      console.log('year  series                     rank  income     spent      bank       shop');
      for (const l of lines) {
        console.log(
          [
            String(l.year).padEnd(5),
            l.series.padEnd(26),
            String(l.rank).padStart(4),
            ('$' + Math.round(l.income / 1000) + 'k').padStart(9),
            ('$' + Math.round(l.spent / 1000) + 'k').padStart(9),
            ('$' + Math.round(l.bank / 1000) + 'k').padStart(9),
            l.shop.toFixed(1).padStart(6),
          ].join('  '),
        );
      }
      expect(lines.length).toBe(SEASONS);
    }
  }, 3_600_000);
});
