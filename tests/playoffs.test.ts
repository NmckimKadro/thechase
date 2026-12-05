import { describe, expect, it } from 'vitest';
import {
  addResult,
  champion,
  newSeason,
  playoffPicture,
  seasonRank,
  type Season,
} from '../src/career/season';
import { seriesById } from '../src/data/ladder';
import { PLAYER } from '../src/data/roster';
import { REGIONAL_TOUR, seriesDrivers } from '../src/data/tour';

const premier = seriesById('premier');
if (!premier) throw new Error('no premier series');
const P = premier;
/** Car numbers, best first; the player is 10th so it makes the playoffs. */
const field = seriesDrivers(P).map((d) => d.number);
field.splice(9, 0, PLAYER.number);

function run(season: Season, order: readonly string[], times = 1): Season {
  let s = season;
  for (let i = 0; i < times; i++) s = addResult(P, s, order, [order[0] ?? '']);
  return s;
}
/** The field with `num` moved to the front. */
const winner = (num: string) => [num, ...field.filter((n) => n !== num)];

describe('Premier Series playoffs', () => {
  it('runs 14 regular-season races, then rounds of 12, 8 and a final 4', () => {
    expect(P.schedule).toHaveLength(20);
    let season = newSeason(P);
    expect(playoffPicture(P, season)?.stage).toBe('regular');
    season = run(season, field, 14);
    const r12 = playoffPicture(P, season);
    expect(r12?.stage).toBe('round');
    expect(r12?.round).toBe(0);
    expect(r12?.alive).toHaveLength(12);
    expect(r12?.alive).toContain(PLAYER.number);
    expect(r12?.alive).not.toContain(field[12]);
    expect(r12?.advance).toBe(8);
  });

  it('a win locks you into the next round, even from the bottom', () => {
    const eleventh = field[11] ?? '';
    let season = run(newSeason(P), field, 14);
    season = run(season, winner(eleventh));
    season = run(season, field, 2);
    const r8 = playoffPicture(P, season);
    expect(r8?.round).toBe(1);
    expect(r8?.alive).toHaveLength(8);
    expect(r8?.alive).toContain(eleventh);
  });

  it('the best finisher of the final four is the champion, whatever the points', () => {
    let season = run(newSeason(P), field, 14 + 3 + 2);
    const final = playoffPicture(P, season);
    expect(final?.round).toBe(2);
    expect(final?.alive).toHaveLength(4);
    const fourth = final?.alive[3] ?? '';
    // Someone outside the final four wins the race; the fourth seed is next best.
    const order = [
      field[30] ?? '',
      fourth,
      ...field.filter((n) => n !== fourth && n !== field[30]),
    ];
    season = run(season, order);
    expect(playoffPicture(P, season)?.stage).toBe('done');
    expect(champion(P, season)?.num).toBe(fourth);
    expect(seasonRank(P, season, fourth)).toBe(1);
    // Out in the round of 12: ranked after the round of 8, ahead of non-playoff drivers.
    const r = seasonRank(P, season, field[11] ?? '');
    expect(r).toBeGreaterThan(8);
    expect(r).toBeLessThanOrEqual(12);
    expect(seasonRank(P, season, field[20] ?? '')).toBeGreaterThan(12);
  });

  it('other series crown the points leader', () => {
    expect(playoffPicture(REGIONAL_TOUR, newSeason(REGIONAL_TOUR))).toBeNull();
  });
});
