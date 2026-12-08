import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/data/roster';
import { TRACKS } from '../src/data/tracks';
import {
  PLAYER_TEAM_ID,
  REGIONAL_TOUR,
  raceTrack,
  seriesDrivers,
  teamOf,
  teamRating,
} from '../src/data/tour';

describe('regional tour data', () => {
  it('runs 11 races on 11 different tracks, rounds in order', () => {
    const { schedule } = REGIONAL_TOUR;
    expect(schedule).toHaveLength(11);
    expect(schedule.map((r) => r.round)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const ids = new Set(schedule.map((r) => r.trackId));
    expect(ids.size).toBe(11);
    for (const r of schedule) expect(TRACKS.map((t) => t.id)).toContain(raceTrack(r).id);
    const kinds = new Set(schedule.map((r) => raceTrack(r).kind));
    expect(kinds).toEqual(new Set(['short', 'intermediate', 'superspeedway']));
  });

  it('fills a 24-car field: every AI driver on exactly one team, the player on theirs', () => {
    const drivers = seriesDrivers(REGIONAL_TOUR);
    expect(drivers).toHaveLength(REGIONAL_TOUR.fieldSize - 1);
    const nums = REGIONAL_TOUR.teams.flatMap((t) => t.drivers);
    expect(new Set(nums).size).toBe(nums.length);
    expect(teamOf(REGIONAL_TOUR, PLAYER.number)?.id).toBe(PLAYER_TEAM_ID);
    for (const d of drivers) expect(teamOf(REGIONAL_TOUR, d.number)).toBeDefined();
  });

  it('has facilities from 1 to 10, the player starting small', () => {
    for (const t of REGIONAL_TOUR.teams) {
      for (const v of Object.values(t.facilities)) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(10);
      }
    }
    const mine = REGIONAL_TOUR.teams.find((t) => t.id === PLAYER_TEAM_ID);
    if (!mine) throw new Error('no player team');
    const others = REGIONAL_TOUR.teams.filter((t) => t !== mine).map(teamRating);
    expect(teamRating(mine)).toBeLessThanOrEqual(Math.min(...others));
  });
});
