import { describe, expect, it } from 'vitest';
import { CAREER_VERSION, newCareer, type Career } from '../src/career/career';
import { recordTiles, seasonLines, trophies } from '../src/career/trophies';
import { migrateCareer } from '../src/game/career-save';
import { addResult, newSeason } from '../src/career/season';
import { PLAYER } from '../src/data/roster';
import { REGIONAL_TOUR, seriesDrivers } from '../src/data/tour';

describe('trophy room and record', () => {
  it('starts empty', () => {
    const c = newCareer(1, 'pro', 'short');
    expect(trophies(c)).toEqual([]);
    expect(recordTiles(c).map((t) => t.value)).toEqual(['1', '0', '0', '0', '0', '0']);
    expect(seasonLines(c)).toEqual([]);
  });

  it('shows titles, moving up and milestones', () => {
    const base = newCareer(1, 'pro', 'short');
    const c: Career = {
      ...base,
      year: 3,
      seriesId: 'truck',
      history: [
        {
          year: 1,
          seriesId: 'regional',
          position: 1,
          points: 400,
          wins: 4,
          champion: PLAYER.number,
        },
        { year: 2, seriesId: 'truck', position: 9, points: 300, wins: 0, champion: '25' },
      ],
      totals: { ...base.totals, starts: 25, wins: 12, lapsLed: 150 },
    };
    const t = trophies(c);
    expect(t.map((x) => x.title)).toEqual([
      'Regional Stock Car Tour champion',
      'Made the Truck Series',
      'First win',
      '10 wins',
      '100 laps led',
    ]);
    expect(t[0]?.kind).toBe('title');
    expect(seasonLines(c)[0]).toBe('Season 2, Truck Series: 9th, 0 wins, 300 points.');
    expect(recordTiles(c).find((r) => r.label === 'Titles')?.value).toBe('1');
  });

  it('brings a version 1 save forward with totals from the season so far', () => {
    const others = seriesDrivers(REGIONAL_TOUR).map((d) => d.number);
    let season = newSeason(REGIONAL_TOUR);
    season = addResult(REGIONAL_TOUR, season, [PLAYER.number, ...others]);
    season = addResult(REGIONAL_TOUR, season, [
      ...others.slice(0, 6),
      PLAYER.number,
      ...others.slice(6),
    ]);
    const rest: Partial<Career> = { ...newCareer(1, 'pro', 'short') };
    delete rest.totals;
    const v1 = {
      ...rest,
      version: 1,
      season,
      history: [{ year: 0, seriesId: 'regional', position: 3, points: 1, wins: 2, champion: '3' }],
    };
    const c = migrateCareer(JSON.parse(JSON.stringify(v1)));
    expect(c?.version).toBe(CAREER_VERSION);
    expect(c?.totals).toEqual({
      starts: 2,
      wins: 3,
      top5: 1,
      top10: 2,
      lapsLed: 0,
      passes: 0,
      earnings: 0,
    });
  });
});
