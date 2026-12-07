import { describe, expect, it } from 'vitest';
import { runBotRace } from '../src/sim';
import { earningsFor, LAP_LED_SHARE, money, WINNER_PURSE } from '../src/data/purse';

describe('race stats for the results screen', () => {
  it('counts laps led, passes and a best lap', () => {
    const r = runBotRace(
      { seed: 3, difficulty: 'rookie', fieldSize: 10, laps: 6, playerSlot: 6 },
      400,
    );
    const st = r.race.stats;
    expect(r.finished).toBe(true);
    // Started P7: a win means at least six spots gained.
    if (r.position === 1) expect(st.passes).toBeGreaterThanOrEqual(6);
    expect(st.passes).toBeGreaterThanOrEqual(7 - r.position);
    expect(st.lapsLed).toBeLessThanOrEqual(6);
    // A lap of Lone Pine at racing speed takes about 11 seconds.
    expect(st.bestLap).toBeGreaterThan(9);
    expect(st.bestLap).toBeLessThan(14);
  });

  it('a car that leads from the front leads laps', () => {
    let led = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const r = runBotRace(
        { seed, difficulty: 'rookie', fieldSize: 6, laps: 5, playerSlot: 0 },
        400,
      );
      led += r.race.stats.lapsLed;
    }
    expect(led).toBeGreaterThan(10);
  });
});

describe('prize money', () => {
  it('pays the winner the most, falling toward the back', () => {
    const win = earningsFor(1, 20, 0);
    expect(win.finish).toBe(WINNER_PURSE);
    const tenth = earningsFor(10, 20, 0).finish;
    const last = earningsFor(20, 20, 0).finish;
    expect(tenth).toBeLessThan(win.finish);
    expect(last).toBeLessThan(tenth);
    expect(last).toBeGreaterThan(0);
  });

  it('the series scales the purse, and laps led add a bonus', () => {
    expect(earningsFor(1, 40, 0, 8).finish).toBe(WINNER_PURSE * 8);
    expect(earningsFor(1, 40, 0).finish).toBe(WINNER_PURSE);
    // Laps led pay a fraction of a CC each, added up before rounding.
    const e = earningsFor(3, 20, 20);
    expect(e.total - earningsFor(3, 20, 0).total).toBe(20 * WINNER_PURSE * LAP_LED_SHARE);
    expect(e.total).toBe(e.finish + e.lapsLed);
  });

  it('formats Chase Cash', () => {
    expect(money(40)).toBe('40 CC');
    expect(money(1250)).toBe('1,250 CC');
  });
});
