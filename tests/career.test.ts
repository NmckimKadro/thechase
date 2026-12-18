import { describe, expect, it } from 'vitest';
import {
  aiCareerCar,
  CAREER_VERSION,
  closeSeason,
  finishRace,
  hireChief,
  newCareer,
  pickGoal,
  raceSetup,
  signSponsor,
  type Career,
} from '../src/career/career';
import { carSetup, shopBills } from '../src/career/facilities';
import { driverSetup, ratingFor } from '../src/career/driver';
import { REGIONAL_TOUR, teamRating } from '../src/data/tour';
import { salaryFor } from '../src/career/crew-chief';
import { addResult } from '../src/career/season';
import { firstDeal } from '../src/career/sponsor';
import {
  CAREER_KEY,
  clearCareer,
  loadCareer,
  migrateCareer,
  saveCareer,
} from '../src/game/career-save';
import { runBotRace } from '../src/sim';
import { PLAYER } from '../src/data/roster';
import { seriesById } from '../src/data/ladder';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const STARS_15 = {
  short: 1.5,
  intermediate: 1.5,
  superspeedway: 1.5,
  drafting: 1.5,
  racecraft: 1.5,
  restarts: 1.5,
};
const NO_PROGRESS = {
  short: 0,
  intermediate: 0,
  superspeedway: 0,
  drafting: 0,
  racecraft: 0,
  restarts: 0,
};

describe('career', () => {
  it('runs a whole season of Short races and starts the next', () => {
    let career: Career = newCareer(42, 'pro', 'short');
    const store = memoryStore();
    const money0 = career.money;
    for (let r = 1; r <= 11; r++) {
      const setup = raceSetup(career);
      expect(setup?.round.round).toBe(r);
      if (!setup) break;
      expect(setup.config.fieldSize).toBe(24);
      expect(setup.config.car).toBeDefined();
      const bot = runBotRace(setup.config, 600);
      expect(bot.race.phase).toBe('finished');
      const out = finishRace(career, bot.race, setup.goal);
      career = out.career;
      expect(out.report.position).toBe(bot.position);
      expect(out.report.prize).toBeGreaterThan(0);
      // Saved after every race, and it loads back the same.
      saveCareer(store, career);
      expect(loadCareer(store)).toEqual(career);
    }
    expect(raceSetup(career)).toBeNull();
    expect(career.money).toBeGreaterThan(money0);
    const closed = closeSeason(career);
    expect(closed.report.summary.year).toBe(1);
    expect(closed.report.summary.position).toBeGreaterThan(0);
    expect(closed.career.year).toBe(2);
    expect(closed.career.history).toHaveLength(1);
    expect(closed.career.driver.age).toBe(20);
    expect(raceSetup(closed.career)?.round.round).toBe(1);
  }, 120_000);

  it('pays a crew chief for the season on hiring, and again at the next season, or loses him', () => {
    const c = newCareer(42, 'pro', 'short');
    const chief = {
      id: 'x',
      name: 'Al Chief',
      stars: 4,
      specialty: 'short' as const,
      salary: 128,
      age: 50,
    };
    expect(hireChief({ ...c, money: 127 }, chief)).toBeNull();
    const hired = hireChief({ ...c, money: 200 }, chief);
    expect(hired?.money).toBe(72);
    expect(hired?.chief?.name).toBe('Al Chief');
    // No salary race by race: the season is already paid.
    if (!hired) throw new Error('not hired');
    const setup = raceSetup(hired);
    if (!setup) throw new Error('no race');
    const bot = runBotRace(setup.config, 600);
    expect(finishRace(hired, bot.race, setup.goal).report.salary).toBe(0);
    // At the season's end the next one is paid at the series' rate, or the chief leaves.
    let done = hired;
    for (let r = 0; r < 11; r++) {
      done = { ...done, season: addResult(REGIONAL_TOUR, done.season, ['88'], []) };
    }
    const rich = closeSeason({ ...done, money: 500 });
    expect(rich.report.chiefPaid).toBe(salaryFor(4, REGIONAL_TOUR.pay));
    expect(rich.career.money).toBe(500 - salaryFor(4, REGIONAL_TOUR.pay));
    expect(rich.career.chief?.name).toBe('Al Chief');
    const poor = closeSeason({ ...done, money: 10 });
    expect(poor.report.chiefLeft).toBe('Al Chief');
    expect(poor.career.chief).toBeNull();
    expect(poor.career.money).toBe(10);
  }, 60_000);

  it('takes the shop bills out of each race', () => {
    const c = newCareer(42, 'pro', 'short');
    const rich: Career = {
      ...c,
      shop: { ...c.shop, facilities: { engine: 10, chassis: 10, body: 10 } },
    };
    const setup = raceSetup(rich);
    if (!setup) throw new Error('no race');
    const bot = runBotRace(setup.config, 600);
    const out = finishRace(rich, bot.race, setup.goal);
    expect(out.report.bills).toBe(shopBills(rich.shop.facilities, 1));
    expect(out.career.money).toBe(
      rich.money + out.report.prize + out.report.sponsor - out.report.salary - out.report.bills,
    );
  }, 60_000);

  it('races for the picked sponsor goal and pays only when it is met', () => {
    const c = signSponsor(newCareer(42, 'pro', 'short'), { ...firstDeal(), bonus: 6 });
    expect(c.goalPick).toBe('regular');
    const hard = pickGoal(c, 'hard');
    const setup = raceSetup(hard);
    if (!setup) throw new Error('no race');
    expect(setup.goal).toEqual(setup.goals.hard);
    expect(setup.goals.hard.target).toBeLessThan(setup.goals.easy.target);
    expect(setup.goals.hard.bonus).toBeGreaterThan(setup.goals.easy.bonus);
    const bot = runBotRace(setup.config, 600);
    const out = finishRace(hard, bot.race, setup.goal);
    expect(out.report.sponsor).toBe(out.report.goalMet ? setup.goal.bonus : 0);
    expect(out.report.goalMet).toBe(
      !bot.race.player.out && out.report.position <= setup.goal.target,
    );
  }, 60_000);

  it('pays nothing toward goals without a sponsor', () => {
    const setup = raceSetup(newCareer(42, 'pro', 'short'));
    if (!setup) throw new Error('no race');
    for (const g of Object.values(setup.goals)) expect(g.bonus).toBe(0);
  });

  it('builds the same race from the same career', () => {
    const c = newCareer(7, 'rookie', 'medium');
    expect(raceSetup(c)).toEqual(raceSetup(c));
    expect(raceSetup(c)?.config.aiNumbers).not.toContain(PLAYER.number);
  });

  it('turns dollars in an old save into Chase Cash', () => {
    const c = newCareer(2, 'pro', 'short');
    const old = {
      ...c,
      version: 3,
      money: 82_400,
      totals: { ...c.totals, earnings: 412_600 },
      chief: {
        ...(c.chief ?? {}),
        name: 'A. Chief',
        stars: 2,
        specialty: 'short',
        age: 50,
        salary: 20_000,
      },
      sponsor: { ...firstDeal(), perRace: 1_500, bonus: 3_000 },
    };
    const up = migrateCareer(JSON.parse(JSON.stringify(old)));
    expect(up?.version).toBe(CAREER_VERSION);
    expect(up?.money).toBe(82);
    expect(up?.totals.earnings).toBe(413);
    expect(up?.chief?.salary).toBe(20);
    // The old race fee (2 CC) folds into the goal pay (3 CC) in version 6.
    expect(up?.sponsor?.bonus).toBe(5);
    expect(up?.sponsor?.level).toBe(0.3);
    expect(up?.goalPick).toBe('regular');
  });

  it('shows renamed teams by their new names and keeps their ids', () => {
    const c = newCareer(3, 'pro', 'short');
    const old = {
      ...c,
      team: '27/14 Racing',
      contract: {
        ...c.contract,
        seriesId: 'premier',
        teamId: '27-14-racing',
        teamName: '27/14 Racing',
      },
    };
    const up = migrateCareer(JSON.parse(JSON.stringify(old)));
    expect(up?.team).toBe('7/11 Racing');
    expect(up?.contract.teamName).toBe('7/11 Racing');
    expect(up?.contract.teamId).toBe('27-14-racing');
    const premier = seriesById('premier');
    expect(premier?.teams.find((t) => t.id === '27-14-racing')?.name).toBe('7/11 Racing');
    expect(premier?.teams.find((t) => t.id === 'coach-gibb-racing')?.name).toBe(
      'Average Joe Racing',
    );
    expect(premier?.teams.find((t) => t.id === 'childers-racing')?.name).toBe('Grandchild Racing');
  });

  it('drops the tire saving rating from version 8 saves', () => {
    const c = newCareer(1, 'pro', 'short');
    const old = {
      ...c,
      version: 8,
      driver: {
        ...c.driver,
        ratings: { ...STARS_15, tireSaving: 2 },
        progress: { ...NO_PROGRESS, tireSaving: 0.5 },
      },
      chief: { ...c.chief, specialty: 'tireSaving' },
    };
    const up = migrateCareer(old);
    expect(up?.version).toBe(CAREER_VERSION);
    expect(up?.driver.ratings).not.toHaveProperty('tireSaving');
    expect(up?.driver).not.toHaveProperty('progress');
    expect(up?.chief?.specialty).toBe('racecraft');
  });

  it('turns version 9 stars and progress into 0-100 ratings', () => {
    const c = newCareer(1, 'pro', 'short');
    const old = {
      ...c,
      version: 9,
      driver: {
        age: 22,
        ratings: { ...STARS_15, short: 3, superspeedway: 5 },
        progress: { ...NO_PROGRESS, short: 0.5, drafting: -0.5 },
      },
    };
    const up = migrateCareer(old);
    expect(up?.driver.ratings.short).toBe(73);
    expect(up?.driver.ratings.superspeedway).toBe(94);
    expect(up?.driver.ratings.intermediate).toBe(52);
    expect(up?.driver.ratings.drafting).toBe(49);
    expect(up?.driver).not.toHaveProperty('progress');
  });

  it('refuses a save it does not understand', () => {
    const store = memoryStore();
    expect(loadCareer(store)).toBeNull();
    store.setItem(CAREER_KEY, '{not json');
    expect(loadCareer(store)).toBeNull();
    expect(migrateCareer({ ...newCareer(1, 'pro', 'short'), version: 99 })).toBeNull();
    expect(migrateCareer({ ...newCareer(1, 'pro', 'short'), money: 'lots' })).toBeNull();
    saveCareer(store, newCareer(1, 'pro', 'short'));
    expect(loadCareer(store)?.seed).toBe(1);
    clearCareer(store);
    expect(loadCareer(store)).toBeNull();
  });
});

describe('AI career cars', () => {
  it('are built by the same rules as yours: shops, chief, track strength and the driver', () => {
    const premier = seriesById('premier');
    if (!premier) throw new Error('no premier');
    const teams = [...premier.teams].sort((a, b) => teamRating(b) - teamRating(a));
    const best = teams[0];
    const worst = teams[teams.length - 1];
    if (!best || !worst) throw new Error('no teams');
    const top = aiCareerCar(best, 5, 'intermediate');
    const back = aiCareerCar(worst, 5, 'intermediate');
    expect(top.car).toBeGreaterThan(back.car);
    expect(top.grip).toBeGreaterThan(back.grip);
    // At least the team's engine shop, as your car gets it.
    expect(1 + top.car).toBeGreaterThanOrEqual(carSetup(best.facilities).speed);
    // Grip: the team's chassis times the driver's rating, as yours.
    const rating = ratingFor(5);
    const driver = driverSetup(
      {
        short: rating,
        intermediate: rating,
        superspeedway: rating,
        drafting: rating,
        racecraft: rating,
        restarts: rating,
      },
      'intermediate',
    );
    expect(top.grip).toBeCloseTo(carSetup(best.facilities).grip * driver.grip, 6);
    // A weaker driver in the same car has less grip, not less top speed.
    const slow = aiCareerCar(best, 3, 'intermediate');
    expect(slow.grip).toBeLessThan(top.grip);
    expect(slow.car).toBeCloseTo(top.car, 9);
  });
});
