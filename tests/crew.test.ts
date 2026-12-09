import { describe, expect, it } from 'vitest';
import type { Board } from '../src/online/server';
import {
  bestChip,
  boardAge,
  crewRecordBanner,
  crewRows,
  lapBoards,
  lapRows,
  skillCard,
} from '../src/ui/crew';
import { newSkill } from '../src/skill/skill';

const member = (n: number, overall: number) => ({
  id: `p${n}`,
  name: `Driver ${n}`,
  face: n,
  overall,
  areas: { short: overall, drafting: overall + 1 },
  races: 10,
});
const board: Board = {
  week: { index: 0, rows: [], last: null },
  code: 'ABC234',
  name: 'Friday Night',
  members: [1, 2, 3, 4, 5, 6, 7].map((n) => member(n, 100 - n * 5)),
  laps: [
    {
      series: 'premier',
      track: 'lone-pine',
      time: 21.45,
      day: '2026-12-08',
      source: 'quick',
      id: 'p2',
      name: 'Driver 2',
    },
    {
      series: 'premier',
      track: 'lone-pine',
      time: 21.38,
      day: '2026-12-09',
      source: 'career',
      id: 'p7',
      name: 'Driver 7',
    },
  ],
};

describe('crew boards words', () => {
  it('shows the top rows, with you last when you are further down', () => {
    const rows = crewRows(board, 'p7');
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 7]);
    expect(rows[4]).toMatchObject({ me: true, gapBefore: true });
    expect(crewRows(board, 'p2').map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it('names the best area for the chip', () => {
    expect(bestChip({ short: 80, drafting: 91 })).toBe('Drafting 91');
    expect(bestChip({})).toBe('');
  });

  it('lists laps fastest first with the gap', () => {
    expect(lapBoards(board)).toEqual([{ series: 'premier', track: 'lone-pine' }]);
    const rows = lapRows(board, 'premier', 'lone-pine', 'p2');
    expect(rows.map((r) => [r.name, r.time, r.gap, r.me])).toEqual([
      ['Driver 7', '21.38', '', false],
      ['Driver 2', '21.45', '+0.07', true],
    ]);
    expect(rows[0]?.when).toBe('Dec 9, Career');
  });

  it('words a crew record and the board age', () => {
    const b = crewRecordBanner([
      {
        code: 'ABC234',
        crew: 'Friday Night',
        series: 'premier',
        track: 'lone-pine',
        time: 21.38,
        beat: { name: 'Darian', time: 21.45 },
      },
    ]);
    expect(b?.title).toBe('New crew track record');
    expect(b?.line).toBe('Sunflower Speedway. Beat Darian by 0.07.');
    expect(crewRecordBanner([])).toBeNull();
    expect(boardAge(0, 1000, false)).toBe('');
    expect(boardAge(0, 0, true)).toBe('Offline');
    expect(boardAge(1000, 1000 + 6 * 60000, false)).toBe('Updated 6 min ago');
  });

  it('shows your skill before you are in a crew', () => {
    const c = skillCard(newSkill());
    expect(c.overall).toBeNull();
    expect(c.rows.every((r) => r.value === '–')).toBe(true);
  });
});
