import { describe, expect, it } from 'vitest';
import { gridScore, startingGrid, type GridEntry } from '../src/sim';

const field: GridEntry[] = [
  { team: 9, stars: 5 }, // strong veteran, top team
  { team: 5, stars: 3 },
  { team: 5, stars: 3 },
  { team: 2, stars: 1 }, // rookie on a weak team
];

describe('starting grid from ratings', () => {
  it('is the same for the same seed', () => {
    expect(startingGrid(field, 42)).toEqual(startingGrid(field, 42));
  });

  it('puts every driver on the grid once', () => {
    expect([...startingGrid(field, 7)].sort()).toEqual([0, 1, 2, 3]);
  });

  it('usually starts the veteran near the front and the rookie near the back', () => {
    let vetFront = 0;
    let rookieBack = 0;
    let rookiePole = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const order = startingGrid(field, seed);
      if (order.indexOf(0) <= 1) vetFront++;
      if (order.indexOf(3) >= 2) rookieBack++;
      if (order[0] === 3) rookiePole++;
    }
    expect(vetFront / 500).toBeGreaterThan(0.9);
    expect(rookieBack / 500).toBeGreaterThan(0.9);
    // Anyone can have a good day, but a rookie on pole is rare.
    expect(rookiePole / 500).toBeLessThan(0.02);
  });

  it('weighs team and stars', () => {
    expect(gridScore({ team: 10, stars: 3 }, 0.5)).toBeGreaterThan(
      gridScore({ team: 1, stars: 3 }, 0.5),
    );
    expect(gridScore({ team: 5, stars: 5 }, 0.5)).toBeGreaterThan(
      gridScore({ team: 5, stars: 1 }, 0.5),
    );
  });
});
