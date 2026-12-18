/**
 * The career economy, measured: careers on Pro with the test driver in the 3D
 * race (the AI in your car, at ECONOMY_SKILL), racing every race, that buy
 * the cheapest shop upgrade they can afford while keeping a reserve (and a few
 * races of shop bills), and take
 * the best ride offer. Prints money and shop levels season by season.
 * Skipped unless ECONOMY_CAREERS is set (npm run balance:economy).
 */
import { describe, expect, it } from 'vitest';
import {
  careerOffers,
  closeSeason,
  finishRace,
  newCareer,
  careerSponsorOffers,
  signSponsor,
  raceSetup,
  seriesOf,
  type Career,
} from '../src/career/career';
import { FACILITY_KEYS, shopBills, upgradeCost, upgradeShop } from '../src/career/facilities';
import { seasonRank } from '../src/career/season';
import { PLAYER } from '../src/data/roster';
import { runRace, TEST_DRIVER_SKILL } from '../src/chase/plan';

const CAREERS = Number(process.env.ECONOMY_CAREERS ?? 0);
const SEASONS = Number(process.env.ECONOMY_SEASONS ?? 10);
const SKILL = Number(process.env.ECONOMY_SKILL ?? TEST_DRIVER_SKILL);
/** The bot keeps this much in the bank before it buys anything. */
const RESERVE = 25;
/** ...and this many races of shop bills at the level it would buy. */
const BILL_RACES = 5;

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
    if (!pick) return { career, spent };
    // Keep the reserve plus a few races of the bigger shop bills.
    const after = { ...career.shop.facilities, [pick.k]: career.shop.facilities[pick.k] + 1 };
    const bills = shopBills(after, seriesOf(career).pay) * BILL_RACES;
    if (career.money - pick.cost < RESERVE + bills) return { career, spent };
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
    // The bot signs the best paying sponsor whenever it has none.
    if (!career.sponsor) {
      const best = [...careerSponsorOffers(career)].sort((a, b) => b.bonus - a.bonus)[0];
      if (best) career = signSponsor(career, best);
    }
    for (;;) {
      const setup = raceSetup(career);
      if (!setup) break;
      const race = runRace(setup.config, { skill: SKILL }).result;
      const out = finishRace(career, race, setup.goal);
      income += out.report.prize + out.report.sponsor - out.report.salary - out.report.bills;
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
      shop: (f.engine + f.chassis + f.body) / 3,
    });
    // The bot signs with the strongest team that wants it, highest series first.
    const best = careerOffers(career).find((o) => o.state === 'wants') ?? null;
    career = closeSeason(career, best).career;
  }
  return lines;
}

describe.skipIf(!CAREERS)('career economy', () => {
  it('prints money and shop levels by season', () => {
    for (let c = 1; c <= CAREERS; c++) {
      const lines = runCareer(c * 7919);
      console.log(`\nCareer ${c} (test driver at ${SKILL})`);
      console.log('year  series                     rank  income     spent      bank       shop');
      for (const l of lines) {
        console.log(
          [
            String(l.year).padEnd(5),
            l.series.padEnd(26),
            String(l.rank).padStart(4),
            Math.round(l.income).toLocaleString('en-US').padStart(9),
            Math.round(l.spent).toLocaleString('en-US').padStart(9),
            Math.round(l.bank).toLocaleString('en-US').padStart(9),
            l.shop.toFixed(1).padStart(6),
          ].join('  '),
        );
      }
      expect(lines.length).toBe(SEASONS);
    }
  }, 3_600_000);
});
