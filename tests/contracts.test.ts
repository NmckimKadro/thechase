import { ratingFor } from '../src/career/driver';
import { fieldOf } from '../src/sim';
import { describe, expect, it } from 'vitest';
import {
  bonusFor,
  CONTRACTS,
  rookieBoard,
  salaryFor,
  teamBoard,
  teamOffers,
  teamStars,
  tierFor,
  type Contract,
  type DriverRecord,
} from '../src/career/contracts';
import { addResult, newSeason } from '../src/career/season';
import { careerOffers, closeSeason, newCareer, raceSetup, type Career } from '../src/career/career';
import { newFans } from '../src/career/fans';
import { LADDER, seriesById } from '../src/data/ladder';
import { migrateCareer } from '../src/game/career-save';
import {
  carNumber,
  DRIVERS,
  HOUSE_SPONSOR,
  PLAYER,
  setActiveRoster,
  setPlayerCar,
} from '../src/data/roster';
import { REGIONAL_TOUR, STARTER_TEAMS, seriesDrivers, type Series } from '../src/data/tour';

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

const rec = (series: Series, pos: number, stars: number): DriverRecord => ({
  series,
  season: seasonAt(series, pos),
  fans: newFans(),
  stars,
});

const starter =
  STARTER_TEAMS[0] ??
  (() => {
    throw new Error('no starter');
  })();
const rookieDeal: Contract = {
  seriesId: 'regional',
  teamId: starter.id,
  teamName: starter.name,
  seasons: 1,
  salary: 0,
};

const series = (id: string) => {
  const s = seriesById(id);
  if (!s) throw new Error(id);
  return s;
};

describe('team stars and tiers', () => {
  it('every series has a 5-star powerhouse and a backmarker', () => {
    for (const s of LADDER) {
      const stars = s.teams
        .filter((t) => t.drivers.some((d) => d !== PLAYER.number))
        .map((t) => teamStars(s, t.facilities));
      expect(Math.max(...stars)).toBe(5);
      expect(tierFor(Math.min(...stars))).toBe('backmarker');
    }
  });

  it('starter teams are backmarkers', () => {
    for (const t of STARTER_TEAMS)
      expect(tierFor(teamStars(REGIONAL_TOUR, t.facilities))).toBe('backmarker');
  });
});

describe('team board', () => {
  it('a poor first season only hears from its own team and the back of the field', () => {
    const rows = teamBoard(rec(REGIONAL_TOUR, 20, 1.5), rookieDeal, starter.facilities, 1, 2);
    const offers = teamOffers(rows);
    expect(offers[0]?.state).toBe('resign');
    expect(offers.every((r) => r.seriesId === 'regional')).toBe(true);
    expect(offers.every((r) => r.stars <= 2.5)).toBe(true);
    expect(rows.some((r) => r.seriesId === 'truck')).toBe(true);
    const locked = rows.find((r) => r.state === 'locked');
    expect(locked?.reason).toMatch(/Needs a/);
  });

  it('a title season opens the top of the series and teams a series up', () => {
    const rows = teamBoard(rec(REGIONAL_TOUR, 1, 2.5), rookieDeal, starter.facilities, 1, 2);
    const reach = rows.filter((r) => r.state === 'wants' || r.reason === 'No open seat');
    expect(reach.some((r) => r.seriesId === 'regional' && r.stars === 5)).toBe(true);
    expect(reach.some((r) => r.seriesId === 'truck')).toBe(true);
    // Nobody in the Premier Series calls a regional driver.
    expect(rows.some((r) => r.seriesId === 'premier')).toBe(false);
  });

  it('no Premier powerhouse wants a driver straight out of the Truck Series', () => {
    const truck = series('truck');
    const mid = truck.teams[5];
    if (!mid) throw new Error('no team');
    const deal: Contract = {
      seriesId: 'truck',
      teamId: mid.id,
      teamName: mid.name,
      seasons: 1,
      salary: 0,
    };
    const rows = teamBoard(rec(truck, 1, 3.5), deal, mid.facilities, 1, 5);
    expect(
      rows.some((r) => r.seriesId === 'premier' && r.stars >= 4.5 && r.state === 'wants'),
    ).toBe(false);
    expect(rows.some((r) => r.seriesId === 'national')).toBe(true);
  });

  it('teams a series up only call after a top-half season', () => {
    const rows = teamBoard(rec(REGIONAL_TOUR, 18, 4), rookieDeal, starter.facilities, 1, 2);
    const truck = rows.filter((r) => r.seriesId === 'truck');
    expect(truck.length).toBeGreaterThan(0);
    expect(truck.some((r) => r.state === 'wants')).toBe(false);
    expect(truck.some((r) => r.reason === 'Needs a top-half season')).toBe(true);
  });

  it('mid-contract only a stronger team or a series up can buy you out', () => {
    const deal = { ...rookieDeal, seasons: 2 };
    const rows = teamBoard(rec(REGIONAL_TOUR, 1, 3), deal, starter.facilities, 1, 2);
    const mine = rows.find((r) => r.teamId === starter.id);
    expect(mine?.state).toBe('yours');
    expect(mine?.reason).toBe('1 season left');
    const myStars = mine?.stars ?? 0;
    for (const r of rows.filter((x) => x.state === 'wants')) {
      expect(r.seriesId !== 'regional' || r.stars >= myStars + CONTRACTS.buyoutStars).toBe(true);
    }
  });

  it('is the same for the same seed and year', () => {
    const a = teamBoard(rec(REGIONAL_TOUR, 3, 2), rookieDeal, starter.facilities, 9, 2);
    const b = teamBoard(rec(REGIONAL_TOUR, 3, 2), rookieDeal, starter.facilities, 9, 2);
    expect(a).toEqual(b);
  });

  it('offers carry a contract length and a salary that grows up the ladder', () => {
    const rows = teamBoard(rec(REGIONAL_TOUR, 1, 2.5), rookieDeal, starter.facilities, 1, 2);
    const offers = teamOffers(rows);
    expect(offers.length).toBeGreaterThan(0);
    for (const r of offers) {
      expect(r.seasons).toBeGreaterThanOrEqual(1);
      expect(r.seasons).toBeLessThanOrEqual(3);
      // The regional tour only offers a seat; series above pay a salary.
      if (r.seriesId === 'regional') expect(r.salary + r.bonus).toBe(0);
      else {
        expect(r.salary).toBeGreaterThan(0);
        expect(r.bonus).toBeGreaterThan(0);
      }
    }
    expect(salaryFor(series('premier'), 3)).toBeGreaterThan(salaryFor(series('truck'), 3));
    expect(salaryFor(series('truck'), 5)).toBeGreaterThan(salaryFor(series('truck'), 2));
  });
});

function careerAt(pos: number, stars = 2): Career {
  const c = newCareer(3, 'pro', 'short');
  const ratings = Object.fromEntries(
    Object.keys(c.driver.ratings).map((k) => [k, ratingFor(stars)]),
  ) as Career['driver']['ratings'];
  return { ...c, driver: { ...c.driver, ratings }, season: seasonAt(REGIONAL_TOUR, pos) };
}

describe('signing at season end', () => {
  it('no offers before the season ends', () => {
    expect(careerOffers(newCareer(3, 'pro', 'short'))).toEqual([]);
  });

  it('moving up takes the new team’s shop and the bonus, and the old team buys back your levels', () => {
    const career = careerAt(1, 2.5);
    career.fans = { ...career.fans, rivals: [{ num: '6', races: 2 }] };
    career.shop = { ...career.shop, facilities: { engine: 6, chassis: 3, body: 2 } };
    const offer = careerOffers(career).find((o) => o.state === 'wants' && o.seriesId === 'truck');
    if (!offer) throw new Error('no truck offer');
    const { career: next, report } = closeSeason(career, offer);
    // The levels bought over the starter team's shop: the old team pays back part of them.
    expect(report.buyout).toBeGreaterThan(0);
    expect(next.seriesId).toBe('truck');
    expect(next.season.seriesId).toBe('truck');
    expect(next.shop.facilities).toEqual(offer.facilities);
    expect(next.money).toBe(career.money + offer.bonus + offer.salary + report.buyout);
    expect(next.fans.rivals).toEqual([]);
    expect(next.team).toBe(offer.teamName);
    expect(next.number).toBe(series('truck').teams.find((t) => t.id === offer.teamId)?.seat);
    expect(next.contract).toEqual({
      seriesId: 'truck',
      teamId: offer.teamId,
      teamName: offer.teamName,
      seasons: offer.seasons,
      salary: offer.salary,
    });
    expect(next.teamShops[`regional/${starter.id}`]?.facilities.engine).toBe(6);
    const setup = raceSetup(next);
    expect(setup && fieldOf(setup.config)).toBe(34);
    expect(() => closeSeason(career, { ...offer, teamId: 'made-up' })).toThrow();
  });

  it('a better team in the same series keeps the series and the rivals', () => {
    const career = careerAt(1, 2.5);
    career.fans = { ...career.fans, rivals: [{ num: '6', races: 2 }] };
    const offer = careerOffers(career).find(
      (o) => o.state === 'wants' && o.seriesId === 'regional',
    );
    if (!offer) throw new Error('no regional offer');
    const next = closeSeason(career, offer).career;
    expect(next.seriesId).toBe('regional');
    expect(next.fans.rivals).toHaveLength(1);
    expect(next.shop.facilities).toEqual(offer.facilities);
  });

  it('staying re-signs when the contract is up, and counts down when it is not', () => {
    const career = careerAt(8);
    const stay = closeSeason(career).career;
    expect(stay.seriesId).toBe('regional');
    expect(stay.contract.teamId).toBe(starter.id);
    expect(stay.contract.seasons).toBeGreaterThanOrEqual(1);
    // Regional teams pay nothing: re-signing there is just the seat.
    expect(stay.money).toBe(career.money);
    const held = closeSeason({ ...career, contract: { ...career.contract, seasons: 3 } }).career;
    expect(held.contract.seasons).toBe(2);
    expect(held.money).toBe(career.money);
    // A Truck deal pays its salary again at the start of each season it runs.
    const paid = closeSeason({
      ...career,
      contract: { ...career.contract, seasons: 3, salary: 40 },
    }).career;
    expect(paid.money).toBe(career.money + 40);
  });
});

describe('old saves', () => {
  it('a version 4 save in the Truck Series gets its renamed team and a contract', () => {
    const c = newCareer(5, 'pro', 'short');
    const old = { ...c, version: 4, seriesId: 'truck', team: 'Bonfire Racing' } as Record<
      string,
      unknown
    >;
    delete old.contract;
    delete old.teamShops;
    const up = migrateCareer(JSON.parse(JSON.stringify(old)));
    const truck = series('truck');
    expect(up?.team).toBe(truck.teams[2]?.name);
    expect(up?.contract).toEqual({
      seriesId: 'truck',
      teamId: truck.teams[2]?.id,
      teamName: truck.teams[2]?.name,
      seasons: 1,
      salary: 0,
    });
    expect(up?.teamShops).toEqual({});
  });

  it('a version 6 save takes the real team numbers', () => {
    const c = newCareer(5, 'pro', 'short');
    const old = {
      ...c,
      version: 6,
      season: { ...c.season, results: [{ round: 1, order: ['3', '88', '43'], led: ['3'] }] },
      fans: { ...c.fans, rivals: [{ num: '43', races: 2 }] },
      history: [
        { year: 0, seriesId: 'regional', position: 2, points: 300, wins: 1, champion: '3' },
      ],
    } as Record<string, unknown>;
    delete old.number;
    const up = migrateCareer(JSON.parse(JSON.stringify(old)));
    expect(up?.season.results[0]?.order).toEqual(['20', '88', '3']);
    expect(up?.season.results[0]?.led).toEqual(['20']);
    expect(up?.fans.rivals[0]?.num).toBe('3');
    expect(up?.history[0]?.champion).toBe('20');
    // Cousin-in-Law runs Brother-In-Law Racing's 57.
    expect(up?.number).toBe('57');
  });

  it('a version 6 save on a replaced Truck team moves to the team that took its place', () => {
    const c = newCareer(5, 'pro', 'short');
    const shop = c.shop;
    const old = {
      ...c,
      version: 6,
      seriesId: 'truck',
      season: { seriesId: 'truck', year: 1, results: [] },
      team: 'Hat Trick Racing',
      contract: {
        seriesId: 'truck',
        teamId: 'hat-trick-racing',
        teamName: 'Hat Trick Racing',
        seasons: 2,
      },
      teamShops: { 'truck/fraction-23-racing': shop, 'regional/kettle-creek': shop },
    } as Record<string, unknown>;
    delete old.number;
    const up = migrateCareer(JSON.parse(JSON.stringify(old)));
    expect(up?.contract).toEqual({
      seriesId: 'truck',
      teamId: 'cowlick-racing',
      teamName: 'Cowlick Racing',
      seasons: 2,
      salary: 0,
    });
    expect(up?.team).toBe('Cowlick Racing');
    expect(Object.keys(up?.teamShops ?? {}).sort()).toEqual([
      'regional/kettle-creek',
      'truck/back-row-motorsports',
    ]);
    expect(up?.number).toBe('16');
  });
});

describe('car numbers', () => {
  it("starts on the team's number and takes the new team's open seat number on a move", () => {
    const c = newCareer(5, 'pro', 'short');
    expect(c.number).toBe('57');
    const career = careerAt(1, 2.5);
    const offer = careerOffers(career).find((o) => o.state === 'wants' && o.seriesId === 'truck');
    if (!offer) throw new Error('no truck offer');
    const team = series('truck').teams.find((t) => t.id === offer.teamId);
    // No picking: the open seat's number, never a teammate's.
    expect(closeSeason(career, offer).career.number).toBe(team?.seat);
    expect(team?.drivers).not.toContain(team?.seat);
    // Staying keeps your number.
    expect(closeSeason({ ...career, number: '57' }).career.number).toBe('57');
  });

  it("shows the teammate whose number you took on the team's seat number", () => {
    const truck = series('truck');
    const team = truck.teams[0];
    const theirs = team?.drivers[0] ?? '';
    setActiveRoster(truck.drivers, 'truck');
    setPlayerCar(HOUSE_SPONSOR, theirs, team?.seat ?? null);
    expect(carNumber(PLAYER.number)).toBe(theirs);
    expect(carNumber(theirs)).toBe(team?.seat);
    expect(carNumber(team?.drivers[1] ?? '')).toBe(team?.drivers[1]);
    // Quick races: a number another driver runs falls back to 88.
    setActiveRoster(DRIVERS);
    setPlayerCar(HOUSE_SPONSOR, '20');
    expect(carNumber(PLAYER.number)).toBe(PLAYER.number);
    setPlayerCar(HOUSE_SPONSOR, '88');
  });
});

describe('manufacturers and development teams (Nolan, 2026-12-18)', () => {
  const regionalShop = { engine: 5, chassis: 5, body: 5 };
  const regional = (id: string): Contract => {
    const t = REGIONAL_TOUR.teams.find((x) => x.id === id);
    if (!t) throw new Error(id);
    return { seriesId: 'regional', teamId: id, teamName: t.name, seasons: 1, salary: 0 };
  };

  it('most tour teams feed a big team of the same make', () => {
    const teams = REGIONAL_TOUR.teams.filter((t) => t.drivers.some((d) => d !== PLAYER.number));
    const fed = teams.filter((t) => t.parent);
    expect(fed.length).toBeGreaterThanOrEqual(teams.length - 2);
    for (const t of fed) {
      const big = LADDER.flatMap((s) => s.teams).find((x) => x.id === t.parent);
      expect(big, t.name).toBeDefined();
      expect(big?.make).toBe(t.make);
    }
    // Every driver still has a seat, and the field is still 24 with you.
    const nums = teams.flatMap((t) => t.drivers);
    expect(new Set(nums).size).toBe(nums.length);
    expect(nums.length + 1).toBe(REGIONAL_TOUR.fieldSize);
    for (const n of nums) expect(DRIVERS.some((d) => d.number === n)).toBe(true);
    for (const t of teams) expect(DRIVERS.some((d) => d.number === t.seat)).toBe(false);
  });

  it('a new career hears from a team of every make the tour runs', () => {
    for (let seed = 1; seed < 30; seed++) {
      const rows = rookieBoard(seed);
      const offers = rows.filter((r) => r.state === 'wants');
      const makes = new Set(rows.map((r) => r.make));
      expect(new Set(offers.map((r) => r.make))).toEqual(makes);
      for (const r of offers) {
        expect(r.salary).toBe(0);
        expect(r.seasons).toBeGreaterThanOrEqual(1);
      }
      // The best teams want a proven driver.
      expect(rows[0]?.state).toBe('locked');
    }
  });

  it('with a manufacturer picked, only its teams call a rookie', () => {
    for (const make of ['crestline', 'pioneer', 'kaze'] as const) {
      const offers = rookieBoard(4, make).filter((r) => r.state === 'wants');
      expect(offers.length).toBeGreaterThan(0);
      for (const r of offers) expect(r.make).toBe(make);
    }
  });

  it('marks each team as your camp, your make or a switch', () => {
    const board = teamBoard(
      rec(REGIONAL_TOUR, 1, 3),
      regional('ashby-motorsports'),
      regionalShop,
      7,
      2,
    );
    const at = (id: string) => board.find((r) => r.teamId === id);
    expect(at('ashby-motorsports')?.tie).toBe('mine');
    expect(at('trident-garage')?.tie).toBe('org'); // Average Joe's truck team
    expect(at('holstein-friesian-racing')?.tie).toBe('make');
    expect(at('corner-store')?.tie).toBe('make');
    expect(at('lokisport-racing')?.tie).toBe('switch');
    expect(at('northstar-racing')?.tie).toBe('switch');
    expect(at('northstar-racing')?.parentName).toBe("Captain's Racing");
  });

  it('switching makes takes more stars and pays half', () => {
    const truck = series('truck');
    const stars = 3.5;
    // The same driver as a Kaze driver and as a Pioneer driver: each truck team at once.
    const asKaze = teamBoard(
      rec(REGIONAL_TOUR, 1, stars),
      regional('corner-store'),
      regionalShop,
      3,
      2,
    );
    const asPioneer = teamBoard(
      rec(REGIONAL_TOUR, 1, stars),
      regional('prairie-fire'),
      regionalShop,
      3,
      2,
    );
    let checked = 0;
    for (const team of truck.teams) {
      const k = asKaze.find((r) => r.teamId === team.id);
      const p = asPioneer.find((r) => r.teamId === team.id);
      if (!k || !p) continue;
      const own = team.make === 'kaze' ? k : team.make === 'pioneer' ? p : null;
      const other = team.make === 'kaze' ? p : team.make === 'pioneer' ? k : null;
      if (!own || !other) continue;
      expect(own.tie).not.toBe('switch');
      expect(other.tie).toBe('switch');
      if (other.state === 'wants') {
        expect(other.salary).toBe(Math.round(salaryFor(truck, other.stars) * CONTRACTS.switchPay));
        expect(other.bonus).toBe(
          Math.round(bonusFor(truck, other.stars, false) * CONTRACTS.switchPay),
        );
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
    // Loyalty opens more doors than switching.
    const wants = (rows: typeof asKaze, make: string, tie: string) =>
      rows.filter(
        (r) => r.seriesId === 'truck' && r.make === make && r.tie === tie && r.state === 'wants',
      ).length;
    expect(CONTRACTS.tieStars.make - CONTRACTS.tieStars.switch).toBeGreaterThanOrEqual(0.75);
    expect(CONTRACTS.tieStars.org).toBeGreaterThan(CONTRACTS.tieStars.make);
    expect(wants(asKaze, 'kaze', 'make') + wants(asKaze, 'kaze', 'org')).toBeGreaterThanOrEqual(
      wants(asPioneer, 'kaze', 'switch'),
    );
  });
});
