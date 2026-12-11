import { TRACKS } from '../src/data/tracks';
import { describe, expect, it } from 'vitest';
import { newCareer, raceSetup, type Career } from '../src/career/career';
import { setupMatters } from '../src/sim';
import { kindWords } from '../src/ui/quick';
import {
  currentWeekend,
  raceOn,
  seasonFor,
  simField,
  simulateRace,
  WEEKENDS,
} from '../src/career/schedule';
import { addResult, champion } from '../src/career/season';
import { LADDER, seriesById } from '../src/data/ladder';
import { PLAYER } from '../src/data/roster';
import { REGIONAL_TOUR, seriesDrivers } from '../src/data/tour';
import { pageOf, placeName, raceDetail, topRows, weekRows } from '../src/ui/schedule';

const PREMIER = seriesById('premier');
const TRUCK = seriesById('truck');
if (!PREMIER || !TRUCK) throw new Error('missing series');

/** The career after the player has run `n` regional rounds (a made-up order). */
function afterRounds(n: number): Career {
  const c = newCareer(7, 'pro', 'short');
  const field = [PLAYER.number, ...seriesDrivers(REGIONAL_TOUR).map((d) => d.number)].slice(
    0,
    REGIONAL_TOUR.fieldSize,
  );
  let season = c.season;
  for (let i = 0; i < n; i++) season = addResult(REGIONAL_TOUR, season, field, [PLAYER.number]);
  return { ...c, season };
}

describe('shared calendar', () => {
  it('the top series races every weekend; the others skip some', () => {
    expect(WEEKENDS).toBe(20);
    expect(PREMIER.schedule.map((r) => r.weekend)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    for (const s of LADDER) {
      const w = s.schedule.map((r) => r.weekend);
      expect([...w].sort((a, b) => a - b)).toEqual(w);
      expect(new Set(w).size).toBe(w.length);
      expect(w[w.length - 1]).toBe(WEEKENDS);
    }
  });

  it('every series on a weekend races at the same track, except standalones', () => {
    for (const s of LADDER) {
      for (const r of s.schedule) {
        if (r.standalone) expect(raceOn(PREMIER, r.weekend)?.trackId).not.toBe(r.trackId);
        else expect(raceOn(PREMIER, r.weekend)?.trackId).toBe(r.trackId);
      }
    }
  });

  it('visits every track somewhere on the ladder', () => {
    const used = new Set(LADDER.flatMap((s) => s.schedule.map((r) => r.trackId)));
    for (const t of TRACKS) expect(used.has(t.id)).toBe(true);
  });
});

describe('the road course', () => {
  it('is on the Truck, National and Premier schedules, not the regional tour', () => {
    for (const id of ['truck', 'national', 'premier']) {
      const s = seriesById(id);
      expect(s && raceOn(s, 14)?.trackId).toBe('seneca-hollow');
    }
    expect(REGIONAL_TOUR.schedule.some((r) => r.trackId === 'seneca-hollow')).toBe(false);
    expect(LADDER.map((s) => s.schedule.length)).toEqual([11, 14, 17, 20]);
  });

  it('sets up as a career race with no car setup to pick', () => {
    const truck = seriesById('truck');
    if (!truck) throw new Error('no Truck Series');
    const at = truck.schedule.findIndex((r) => r.trackId === 'seneca-hollow');
    let c: Career = { ...newCareer(5, 'pro', 'short'), seriesId: 'truck' };
    const results = truck.schedule.slice(0, at).map((r) => simulateRace(truck, r, 5, 1));
    c = { ...c, season: { ...c.season, results } };
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race to set up');
    expect(setup.track.id).toBe('seneca-hollow');
    expect(setup.track.road).toBe(true);
    expect(setupMatters(setup.track)).toBe(false);
    expect(kindWords(setup.track)).toBe('Road course');
  });
});

describe('simulated races', () => {
  it('runs the whole field the same way every time', () => {
    const race = PREMIER.schedule[0];
    if (!race) throw new Error('no race');
    const a = simulateRace(PREMIER, race, 5, 1);
    expect(a).toEqual(simulateRace(PREMIER, race, 5, 1));
    expect(new Set(a.order)).toEqual(new Set(simField(PREMIER)));
    expect(a.led).toContain(a.order[0]);
    expect(simulateRace(PREMIER, race, 6, 1).order).not.toEqual(a.order);
  });

  it('the better drivers finish ahead more often, but not always', () => {
    const drivers = seriesDrivers(PREMIER).slice(0, PREMIER.fieldSize);
    const best = [...drivers].sort((a, b) => b.rating - a.rating).slice(0, 5);
    const worst = [...drivers].sort((a, b) => a.rating - b.rating).slice(0, 5);
    let bestAvg = 0;
    let worstAvg = 0;
    const winners = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      for (const race of PREMIER.schedule) {
        const r = simulateRace(PREMIER, race, seed, 1);
        if (r.order[0]) winners.add(r.order[0]);
        for (const d of best) bestAvg += r.order.indexOf(d.number) + 1;
        for (const d of worst) worstAvg += r.order.indexOf(d.number) + 1;
      }
    }
    expect(bestAvg).toBeLessThan(worstAvg / 2);
    expect(winners.size).toBeGreaterThan(8);
  });
});

describe('the season across series', () => {
  it('a new career: nothing has run anywhere yet', () => {
    const c = newCareer(7, 'pro', 'short');
    expect(currentWeekend(c)).toBe(1);
    for (const s of LADDER) expect(seasonFor(c, s).results).toHaveLength(0);
  });

  it('other series run every weekend before the player’s next race', () => {
    const c = afterRounds(2);
    // Regional round 3 is on weekend 4: weekends 1 to 3 have run.
    expect(currentWeekend(c)).toBe(4);
    expect(seasonFor(c, PREMIER).results).toHaveLength(3);
    expect(seasonFor(c, TRUCK).results).toHaveLength(2);
    expect(seasonFor(c, REGIONAL_TOUR)).toBe(c.season);
  });

  it('once the player’s season is over, every series is over', () => {
    const c = afterRounds(11);
    for (const s of LADDER) expect(seasonFor(c, s).results).toHaveLength(s.schedule.length);
    expect(champion(PREMIER, seasonFor(c, PREMIER))).not.toBeNull();
  });
});

describe('schedule screen', () => {
  it('pages the weekends five at a time', () => {
    expect(pageOf(1)).toBe(0);
    expect(pageOf(5)).toBe(0);
    expect(pageOf(6)).toBe(1);
    expect(pageOf(20)).toBe(3);
  });

  it('a short result table always shows your finish', () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ pos: i + 1, me: i === 13 }));
    expect(topRows(rows, 6).map((r) => r.pos)).toEqual([1, 2, 3, 4, 5, 14]);
    const front = rows.map((r) => ({ ...r, me: r.pos === 2 }));
    expect(topRows(front, 6).map((r) => r.pos)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("names an off weekend's track by its place", () => {
    expect(placeName('Sand Coast International Speedway')).toBe('Sand Coast');
    expect(placeName('Peach State Motor Speedway')).toBe('Peach State');
    expect(placeName('Tri-Peaks Raceway')).toBe('Tri-Peaks');
    expect(placeName('The Handle')).toBe('The Handle');
  });

  it('lists all 20 weekends, with the off ones', () => {
    const c = afterRounds(2);
    const rows = weekRows(c, REGIONAL_TOUR);
    expect(rows).toHaveLength(20);
    expect(rows.filter((r) => r.state === 'off')).toHaveLength(9);
    expect(rows[0]).toMatchObject({ state: 'done', winner: 'You won', mine: null });
    expect(rows[1]).toMatchObject({
      state: 'off',
      name: 'Off weekend',
      track: 'The others race at Peach State',
    });
    expect(rows[3]).toMatchObject({ state: 'next', round: 3 });
    const premier = weekRows(c, PREMIER);
    expect(premier.filter((r) => r.state === 'done')).toHaveLength(3);
    expect(premier[3]?.state).toBe('next');
    expect(premier[0]?.winner).toMatch(/^#\d+ /);
  });

  it('shows a race result with the points each car scored', () => {
    const c = afterRounds(2);
    const d = raceDetail(c, PREMIER, 1);
    expect(d?.rows).toHaveLength(PREMIER.fieldSize - 1);
    expect(d?.rows[0]?.points).toBe(41);
    expect(d?.where).toBe('Round 1 of 20 · Weekend 1');
    expect(raceDetail(c, PREMIER, 4)?.note).toBe('Runs this weekend.');
    expect(raceDetail(c, REGIONAL_TOUR, 3)?.note).toBe('Your next race.');
    expect(raceDetail(c, PREMIER, 9)?.note).toBe('Not run yet.');
  });
});
