import { describe, expect, it } from 'vitest';
import { driverIn, LADDER, nextSeries, seriesById, seriesTrack } from '../src/data/ladder';
import { raceTrack, REGIONAL_TOUR, seriesDrivers, STARTER_TEAMS, teamOf } from '../src/data/tour';
import { PREMIER_SERIES, TRUCK_SERIES } from '../src/data/series';
import { PLAYER } from '../src/data/roster';
import { trackById } from '../src/data/tracks';

describe('the career ladder', () => {
  it('climbs from the regional tour to the Premier Series', () => {
    expect(LADDER.map((s) => s.id)).toEqual(['regional', 'truck', 'national', 'premier']);
    expect(LADDER.map((s) => s.fieldSize)).toEqual([24, 34, 38, 40]);
    expect(LADDER.map((s) => s.schedule.length)).toEqual([11, 14, 17, 20]);
    expect(LADDER.map((s) => s.tier)).toEqual([2, 3, 4, 5]);
    expect(nextSeries(LADDER[0] ?? LADDER[1] ?? LADDER[2] ?? (null as never))?.id).toBe('truck');
    expect(nextSeries(seriesById('premier') ?? (null as never))).toBeNull();
  });

  it('fills every field with its own drivers, one team each, numbers unique', () => {
    for (const s of LADDER) {
      const drivers = seriesDrivers(s);
      expect(drivers.length).toBeGreaterThanOrEqual(s.fieldSize - 1);
      const nums = drivers.map((d) => d.number);
      expect(new Set(nums).size).toBe(nums.length);
      expect(nums).not.toContain(PLAYER.number);
      for (const d of drivers) {
        expect(teamOf(s, d.number)).toBeDefined();
        expect(driverIn(s, d.number)).toBe(d);
        expect(d.rating).toBeGreaterThanOrEqual(0.5);
        expect(d.rating).toBeLessThanOrEqual(5);
      }
      for (const r of s.schedule) expect(() => raceTrack(r)).not.toThrow();
    }
  });

  it("gives each team its real team's car numbers, and the player a free seat on it", () => {
    for (const s of LADDER) {
      const nums = s.drivers.map((d) => d.number);
      expect(new Set(nums).size).toBe(nums.length);
      expect(nums).not.toContain(PLAYER.number);
      for (const t of s.teams) {
        for (const n of t.drivers) {
          if (n !== PLAYER.number) expect(nums).toContain(n);
        }
        expect(t.seat).toMatch(/^\d{1,2}$/);
        expect(nums).not.toContain(t.seat);
      }
    }
    for (const t of STARTER_TEAMS) {
      expect(REGIONAL_TOUR.drivers.map((d) => d.number)).not.toContain(t.seat);
    }
    const penske = PREMIER_SERIES.teams.find((t) => t.name === "Captain's Racing");
    expect(penske?.drivers).toEqual(['2', '12', '22']);
    expect(seriesDrivers(PREMIER_SERIES)).toHaveLength(PREMIER_SERIES.drivers.length);
    expect(seriesDrivers(TRUCK_SERIES)).toHaveLength(TRUCK_SERIES.drivers.length);
  });

  it('never repeats a driver or sponsor name across the ladder', () => {
    const all = LADDER.flatMap((s) => s.drivers);
    expect(all.length).toBeGreaterThanOrEqual(120);
    const names = all.map((d) => `${d.first} ${d.last}`);
    expect(new Set(names).size).toBe(names.length);
    // A team can run in more than one series, like real teams, but only once in each.
    for (const s of LADDER) {
      const teams = s.teams.map((t) => t.id);
      expect(new Set(teams).size).toBe(teams.length);
    }
    // Rookies are the weakest drivers in their own series (stars rise with the series).
    for (const s of LADDER) {
      const low = Math.min(...s.drivers.map((d) => d.rating));
      expect(s.drivers.filter((d) => d.style === 'rookie' && d.rating > low + 1)).toEqual([]);
    }
    const sponsors = all.map((d) => d.sponsor.name);
    expect(new Set(sponsors).size).toBe(sponsors.length);
  });

  it('gets better drivers higher up', () => {
    const avg = (i: number) => {
      const d = LADDER[i]?.drivers ?? [];
      return d.reduce((a, b) => a + b.rating, 0) / d.length;
    };
    expect(avg(1)).toBeLessThan(avg(2));
    expect(avg(2)).toBeLessThan(avg(3));
  });

  it('races trucks slower and premier cars faster on the same track', () => {
    const truck = seriesById('truck');
    const premier = seriesById('premier');
    if (!truck || !premier) throw new Error('missing series');
    const round = { round: 1, weekend: 1, name: '', trackId: 'bayshore' };
    const base = trackById('bayshore');
    expect(seriesTrack(truck, round).power ?? 1).toBeLessThan(1);
    expect(seriesTrack(premier, round).mph).toBeGreaterThan(seriesTrack(truck, round).mph);
    expect(seriesTrack(truck, round).miles).toBe(base.miles);
  });
});
