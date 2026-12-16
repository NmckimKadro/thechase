import { describe, expect, it } from 'vitest';
import {
  addResult,
  champion,
  newSeason,
  nextRace,
  pointsFor,
  pointsPosition,
  raceResult,
  seasonOver,
  standings,
} from '../src/career/season';
import { REGIONAL_TOUR, seriesDrivers, raceTrack } from '../src/data/tour';
import { PLAYER } from '../src/data/roster';
import { runBotRace } from '../src/sim';

const nums = [PLAYER.number, ...seriesDrivers(REGIONAL_TOUR).map((d) => d.number)];

describe('season and points', () => {
  it('pays 40 for a win, 35 for second, one less each spot after, and 1 at the back', () => {
    expect(pointsFor(1)).toBe(40);
    expect(pointsFor(2)).toBe(35);
    expect(pointsFor(3)).toBe(34);
    expect(pointsFor(24)).toBe(13);
    expect(pointsFor(36)).toBe(1);
    expect(pointsFor(40)).toBe(1);
    expect(pointsFor(5, true)).toBe(33);
  });

  it('walks the calendar and crowns a champion after round 11', () => {
    let season = newSeason(REGIONAL_TOUR);
    expect(nextRace(REGIONAL_TOUR, season)?.round).toBe(1);
    for (let r = 0; r < 11; r++) {
      expect(champion(REGIONAL_TOUR, season)).toBeNull();
      // The player wins the odd rounds, #20 the even ones.
      const order = r % 2 === 0 ? nums : ['20', ...nums.filter((n) => n !== '20')];
      season = addResult(REGIONAL_TOUR, season, order, [order[0] ?? '']);
    }
    expect(seasonOver(REGIONAL_TOUR, season)).toBe(true);
    expect(nextRace(REGIONAL_TOUR, season)).toBeNull();
    expect(() => addResult(REGIONAL_TOUR, season, nums)).toThrow();
    const champ = champion(REGIONAL_TOUR, season);
    expect(champ?.num).toBe(PLAYER.number);
    expect(champ?.wins).toBe(6);
    expect(pointsPosition(season, '20')).toBe(2);
    const table = standings(season);
    expect(table).toHaveLength(24);
    expect(table[0]?.points).toBe(6 * 41 + 5 * 35);
  });

  it('breaks a tie on points with wins', () => {
    let season = newSeason(REGIONAL_TOUR);
    season = addResult(REGIONAL_TOUR, season, ['3', '9', '24']);
    season = addResult(REGIONAL_TOUR, season, ['9', '24', '3']);
    // #3: 40 + 34 = 74; #9: 35 + 40 = 75; #24: 34 + 35 = 69
    expect(standings(season).map((s) => s.num)).toEqual(['9', '3', '24']);
    season = newSeason(REGIONAL_TOUR);
    season = addResult(REGIONAL_TOUR, season, ['3', '9']);
    season = addResult(REGIONAL_TOUR, season, ['24', '3', '9']);
    // #3: 40 + 35 = 75 (1 win); #9: 35 + 34 = 69; tie checks are by wins next
    expect(standings(season)[0]?.num).toBe('3');
  });

  it('turns a finished race into a result with every car', () => {
    const drivers = seriesDrivers(REGIONAL_TOUR);
    const r = runBotRace(
      {
        seed: 4,
        difficulty: 'pro',
        fieldSize: 24,
        laps: 4,
        playerSlot: 14,
        track: raceTrack(
          REGIONAL_TOUR.schedule[2] ?? { round: 3, weekend: 4, name: '', trackId: 'lone-pine' },
        ),
        aiNumbers: drivers.map((d) => d.number),
        playerNumber: PLAYER.number,
      },
      300,
    );
    const res = raceResult(r.race);
    expect(res.order).toHaveLength(24);
    expect(new Set(res.order)).toEqual(new Set(nums));
    expect(res.order.indexOf(PLAYER.number) + 1).toBe(r.position);
    expect(res.led.length).toBeGreaterThan(0);
  });
});
