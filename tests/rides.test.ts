import { describe, expect, it } from 'vitest';
import { careerOffers, closeSeason, newCareer, raceSetup, type Career } from '../src/career/career';
import { rideOffers, RIDES } from '../src/career/rides';
import { addResult, newSeason } from '../src/career/season';
import { newFans } from '../src/career/fans';
import { seriesById } from '../src/data/ladder';
import { PLAYER } from '../src/data/roster';
import { REGIONAL_TOUR, seriesDrivers, teamRating, type Series } from '../src/data/tour';

/** A whole season with the player finishing `pos` every round. */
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

function careerAt(pos: number): Career {
  return { ...newCareer(3, 'pro', 'short'), season: seasonAt(REGIONAL_TOUR, pos) };
}

describe('ride offers', () => {
  it('a title season hears from the best teams in the next series', () => {
    const offers = rideOffers(REGIONAL_TOUR, seasonAt(REGIONAL_TOUR, 1), newFans(), 2, 1);
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(offers.length).toBeLessThanOrEqual(RIDES.maxOffers);
    const truck = seriesById('truck');
    if (!truck) throw new Error('no truck series');
    const best = [...truck.teams].sort((a, b) => teamRating(b) - teamRating(a))[0];
    expect(offers.every((o) => o.seriesId === 'truck')).toBe(true);
    expect(offers[0]?.teamId).toBe(best?.id);
  });

  it('a middling season hears from the back of the field, a poor one from nobody', () => {
    const fair = rideOffers(REGIONAL_TOUR, seasonAt(REGIONAL_TOUR, 4), newFans(), 2, 1);
    const top = rideOffers(REGIONAL_TOUR, seasonAt(REGIONAL_TOUR, 1), newFans(), 2, 1);
    const level = (o: (typeof top)[number]) =>
      o.facilities.engine + o.facilities.chassis + o.facilities.body + o.facilities.fanZone;
    expect(fair.length).toBeGreaterThan(0);
    expect(level(fair[0] ?? (top[0] as never))).toBeLessThan(level(top[0] as never));
    expect(rideOffers(REGIONAL_TOUR, seasonAt(REGIONAL_TOUR, 20), newFans(), 2, 1)).toEqual([]);
  });

  it('none at the top of the ladder, and none before the season ends', () => {
    const premier = seriesById('premier');
    if (!premier) throw new Error('no premier series');
    expect(rideOffers(premier, seasonAt(premier, 1), newFans(), 5, 1)).toEqual([]);
    expect(careerOffers(newCareer(3, 'pro', 'short'))).toEqual([]);
  });

  it('signing moves the career up with the new team’s shop and a bonus', () => {
    const career = careerAt(1);
    career.fans = { ...career.fans, rivals: [{ num: '3', races: 2 }] };
    const offer = careerOffers(career)[0];
    if (!offer) throw new Error('no offer');
    const { career: next } = closeSeason(career, offer);
    expect(next.seriesId).toBe('truck');
    expect(next.season.seriesId).toBe('truck');
    expect(next.shop.facilities).toEqual(offer.facilities);
    expect(next.money).toBe(career.money + offer.bonus);
    expect(next.fans.rivals).toEqual([]);
    const setup = raceSetup(next);
    expect(setup?.config.fieldSize).toBe(34);
    expect(setup?.track.draft).toBeGreaterThan(0);
    // Staying put keeps the series and the shop.
    const stay = closeSeason(career).career;
    expect(stay.seriesId).toBe('regional');
    expect(() => closeSeason(career, { ...offer, teamId: 'made-up' })).toThrow();
  });
});
