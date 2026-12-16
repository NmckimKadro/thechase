import { describe, expect, it } from 'vitest';
import {
  addResult,
  champion,
  chasePicture,
  chaseSeed,
  newSeason,
  pointsFor,
  seasonRank,
  standings,
  type Season,
} from '../src/career/season';
import { seriesById } from '../src/data/ladder';
import { PLAYER } from '../src/data/roster';
import type { Series } from '../src/data/tour';
import { REGIONAL_TOUR, seriesDrivers } from '../src/data/tour';

function get(id: string): Series {
  const s = seriesById(id);
  if (!s) throw new Error(`no ${id} series`);
  return s;
}
const P = get('premier');

/** Car numbers, best first, with the player 10th. */
function fieldOf(series: Series): string[] {
  const field = seriesDrivers(series).map((d) => d.number);
  field.splice(9, 0, PLAYER.number);
  return field;
}
const field = fieldOf(P);

function run(series: Series, season: Season, order: readonly string[], times = 1): Season {
  let s = season;
  for (let i = 0; i < times; i++) s = addResult(series, s, order, [order[0] ?? '']);
  return s;
}
/** The field with `num` moved to the front. */
const winner = (num: string) => [num, ...field.filter((n) => n !== num)];

describe('the Chase', () => {
  it('runs in the top three series, sized like NASCAR', () => {
    expect(REGIONAL_TOUR.chase).toBeUndefined();
    expect(get('truck').chase).toMatchObject({ regular: 10, size: 10 });
    expect(get('national').chase).toMatchObject({ regular: 12, size: 10 });
    expect(P.chase).toMatchObject({ regular: 14, size: 16 });
    expect(chasePicture(REGIONAL_TOUR, newSeason(REGIONAL_TOUR))).toBeNull();
  });

  it("seeds like NASCAR's 2026 reset, scaled by the step", () => {
    const cup = { regular: 26, size: 16, step: 5 };
    expect([1, 2, 3, 4, 16].map((s) => chaseSeed(cup, s))).toEqual([2100, 2075, 2065, 2060, 2000]);
    const fmt = P.chase;
    if (!fmt) throw new Error('no chase');
    expect(chaseSeed(fmt, 16)).toBe(2000);
    expect(chaseSeed(fmt, 1)).toBeGreaterThan(chaseSeed(fmt, 2));
  });

  it('a win pays 55 in the Chase series, 40 in the regional tour', () => {
    expect(pointsFor(1, false, 'premier')).toBe(55);
    expect(pointsFor(1, false, 'regional')).toBe(40);
    expect(pointsFor(2, false, 'premier')).toBe(35);
  });

  it('the top 16 after 14 races make it, reset by seed', () => {
    let season = run(P, newSeason(P), field, 13);
    expect(chasePicture(P, season)?.stage).toBe('regular');
    season = run(P, season, field);
    const c = chasePicture(P, season);
    expect(c?.stage).toBe('chase');
    expect(c?.races).toBe(6);
    expect(c?.table).toHaveLength(16);
    expect(c?.table.map((r) => r.num)).toContain(PLAYER.number);
    expect(c?.table.map((r) => r.num)).not.toContain(field[16]);
    if (P.chase) expect(c?.table[0]?.points).toBe(chaseSeed(P.chase, 1));
  });

  it('a win does not lock anyone in: points after the last race decide it', () => {
    // 15th in points wins every Chase race but one, so it catches the top seed.
    const fifteenth = field[14] ?? '';
    let season = run(P, newSeason(P), field, 14);
    season = run(P, season, winner(fifteenth), 6);
    const done = chasePicture(P, season);
    expect(done?.stage).toBe('done');
    expect(champion(P, season)?.num).toBe(fifteenth);
    expect(seasonRank(P, season, fifteenth)).toBe(1);
    // Outside the Chase: ranked after all 16, even with more season points.
    expect(seasonRank(P, season, field[16] ?? '')).toBe(17);
    expect(standings(season)[0]?.num).not.toBe(fifteenth);
  });

  it('a regular-season win alone does not get you in', () => {
    const lucky = field[16] ?? '';
    const back = [...field.filter((n) => n !== lucky), lucky];
    let season = run(P, newSeason(P), winner(lucky));
    season = run(P, season, back, 13);
    expect(standings(season).find((s) => s.num === lucky)?.wins).toBe(1);
    expect(chasePicture(P, season)?.table.map((r) => r.num)).not.toContain(lucky);
  });
});
