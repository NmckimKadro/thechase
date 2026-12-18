import { describe, expect, it } from 'vitest';
import { plainRace } from './race-helper';
import { trackById } from '../src/data/tracks';
import { chaseLapSeconds } from '../src/chase/sim';
import { earningsFor, LAP_LED_SHARE, money, WINNER_PURSE } from '../src/data/purse';

const track = trackById('lone-pine');

describe('race stats for the results screen', () => {
  it('counts laps led, passes and a best lap', () => {
    const r = plainRace({
      seed: 3,
      difficulty: 'rookie',
      fieldSize: 10,
      laps: 4,
      playerSlot: 6,
      track,
    });
    const st = r.stats;
    expect(r.order).toHaveLength(10);
    expect(r.order[r.position - 1]).toBe(r.playerNumber);
    expect(st.passes).toBeGreaterThanOrEqual(7 - r.position);
    expect(st.lapsLed).toBeLessThanOrEqual(4);
    // A lap at racing speed is close to the track's lap time.
    const lap = chaseLapSeconds(track);
    expect(st.bestLap).toBeGreaterThan(lap * 0.85);
    expect(st.bestLap).toBeLessThan(lap * 1.25);
    expect(st.fieldBest).toBeGreaterThan(0);
  });

  it('a car that leads laps is named a leader', () => {
    const r = plainRace({
      seed: 5,
      difficulty: 'rookie',
      fieldSize: 6,
      laps: 3,
      playerSlot: 0,
      track,
    });
    expect(r.stats.leaders.length).toBeGreaterThan(0);
    if (r.stats.lapsLed > 0) expect(r.stats.leaders).toContain(r.playerNumber);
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
