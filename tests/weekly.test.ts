import { describe, expect, it } from 'vitest';
import { beats, weekEnd, weekIndex, weekOpen, weekStart, WEEK_MS } from '../src/online/week';
import { addWeekRun, newOnline } from '../src/online/client';
import { weekLeft, weeklyRace, weeklyRows } from '../src/ui/weekly';
import { TRACKS } from '../src/data/tracks';
import type { Board } from '../src/online/client';

describe('weekly race calendar', () => {
  it('turns the week Monday 08:00 UTC (late Sunday night in the US)', () => {
    const sun = Date.UTC(2026, 11, 14, 7, 59);
    const mon = Date.UTC(2026, 11, 14, 8, 0);
    expect(weekIndex(mon)).toBe(weekIndex(sun) + 1);
    expect(weekStart(weekIndex(mon))).toBe(mon);
    expect(weekEnd(weekIndex(sun))).toBe(mon);
  });

  it('takes last week’s result only just after it ended', () => {
    const w = weekIndex(Date.UTC(2026, 11, 10));
    expect(weekOpen(w, weekEnd(w) + 3600_000)).toBe(true);
    expect(weekOpen(w, weekEnd(w) + 3 * 3600_000)).toBe(false);
    expect(weekOpen(w + 1, weekStart(w) + 1)).toBe(false);
  });

  it('ranks by finish, then best lap, no lap last', () => {
    const r = (finish: number, bestLap: number) => ({ finish, field: 20, bestLap });
    expect(beats(r(3, 22), r(4, 20))).toBe(true);
    expect(beats(r(4, 21), r(4, 22))).toBe(true);
    expect(beats(r(4, 0), r(4, 22))).toBe(false);
    expect(beats(r(4, 22), null)).toBe(true);
  });
});

describe('weekly race', () => {
  it('is the same race for everyone each week, and every track comes up in 20 weeks', () => {
    const w = weekIndex(Date.UTC(2026, 11, 10));
    const a = weeklyRace(w);
    const b = weeklyRace(w);
    expect(a.seed).toBe(b.seed);
    expect(a.driver.number).toBe(b.driver.number);
    expect(a.field).not.toContain(a.driver);
    expect(a.field.length + 1).toBeLessThanOrEqual(20);
    expect(weeklyRace(w + 1).seed).not.toBe(a.seed);
    const seen = new Set(
      Array.from({ length: TRACKS.length }, (_, i) => weeklyRace(w + i).track.id),
    );
    expect(seen.size).toBe(TRACKS.length);
    const series = new Set(Array.from({ length: 8 }, (_, i) => weeklyRace(w + i).series.id));
    expect(series.size).toBe(4);
  });

  it('counts tries and keeps the best run on the device', () => {
    let o = newOnline();
    o = addWeekRun(o, 100, { finish: 5, field: 20, bestLap: 21 });
    o = addWeekRun(o, 100, { finish: 8, field: 20, bestLap: 20 });
    expect(o.week).toMatchObject({ week: 100, finish: 5, tries: 2, posted: false });
    o = addWeekRun(o, 101, { finish: 9, field: 20, bestLap: 20 });
    expect(o.week).toMatchObject({ week: 101, finish: 9, tries: 1 });
  });

  it('says how long is left and lists the crew best first, you kept in view', () => {
    const w = 3000;
    expect(weekLeft(w, weekEnd(w) - 3.5 * 24 * 3600_000)).toBe('3 days left');
    expect(weekLeft(w, weekEnd(w) - 30 * 3600_000)).toBe('Last day');
    expect(weekLeft(w, weekEnd(w) - 5 * 3600_000 + 1)).toBe('5 h left');
    expect(weekLeft(w, weekEnd(w) + 1)).toBe('Over');
    expect(WEEK_MS).toBe(604_800_000);
    const rows = Array.from({ length: 7 }, (_, i) => ({
      id: `p${i}`,
      name: `Driver ${i}`,
      face: i,
      finish: i + 1,
      field: 20,
      bestLap: 21 + i / 10,
      tries: i + 1,
    }));
    const board = {
      code: 'ABC234',
      name: 'Crew',
      members: [],
      laps: [],
      week: { index: w, rows, last: null },
    } as Board;
    const shown = weeklyRows(board, 'p6', 5);
    expect(shown.map((r) => r.finish)).toEqual(['P1', 'P2', 'P3', 'P4', 'P7']);
    expect(shown[4]).toMatchObject({ me: true, note: 'Best lap 21.60, 7 tries' });
  });
});
