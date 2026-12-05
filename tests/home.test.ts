import { describe, expect, it } from 'vitest';
import { finishRace, newCareer, raceSetup, type Career } from '../src/career/career';
import { runBotRace } from '../src/sim';
import { homeView, shortMoney } from '../src/ui/home';

function afterRaces(n: number): Career {
  let c = newCareer(7, 'pro', 'short');
  for (let i = 0; i < n; i++) {
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race');
    c = finishRace(c, runBotRace(setup.config, 600).race, setup.goal).career;
  }
  return c;
}

describe('home screen', () => {
  it('teaches first, then offers a career', () => {
    expect(homeView(null, false).hero.kind).toBe('learn');
    const v = homeView(null, true);
    expect(v.hero.kind).toBe('start');
    expect(v.tiles.map((t) => t.id)).toEqual(['quick', 'paint']);
  });

  it('puts the next race up front with six tiles beside it', () => {
    const v = homeView(newCareer(1, 'pro', 'short'), true);
    expect(v.series).toBe('Regional Stock Car Tour');
    expect(v.sub).toBe('Season 1 · Round 1 of 11');
    expect(v.hero.kind).toBe('race');
    expect(v.tiles.map((t) => t.id)).toEqual([
      'standings',
      'garage',
      'paint',
      'deals',
      'record',
      'quick',
    ]);
    // Before the first race the market is open, and the tile says so.
    const deals = v.tiles.find((t) => t.id === 'deals');
    expect(deals?.hot).toBe(true);
    expect(v.tiles.find((t) => t.id === 'standings')?.value).toBe('New');
    if (v.hero.kind === 'race') expect(v.hero.note).not.toBeNull();
  });

  it('shows the points spot and the wins after a few races', () => {
    const c = afterRaces(2);
    const v = homeView(c, true);
    expect(v.sub).toBe('Season 1 · Round 3 of 11');
    expect(v.tiles.find((t) => t.id === 'standings')?.value).toMatch(/^\d+(st|nd|rd|th)$/);
    expect(v.tiles.find((t) => t.id === 'record')?.sub).toMatch(/in 2 starts$/);
    expect(v.tiles.find((t) => t.id === 'deals')?.hot).toBe(false);
    if (v.hero.kind === 'race') expect(v.hero.note).toBeNull();
  });

  it('writes money short enough for a tile', () => {
    expect(shortMoney(950)).toBe('$950');
    expect(shortMoney(82_400)).toBe('$82K');
    expect(shortMoney(1_250_000)).toBe('$1.3M');
    expect(shortMoney(2_000_000)).toBe('$2M');
    expect(shortMoney(14_500_000)).toBe('$15M');
  });
});
