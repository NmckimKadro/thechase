import { beforeEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { ApiError, handle, resetSchemaCache, type Board, type Db } from '../src/online/server';

let db: Db;
beforeEach(async () => {
  resetSchemaCache();
  const pg = new PGlite();
  db = { query: (text, params) => pg.query(text, params as unknown[]) as never };
});

const who = (n: number) => ({
  id: `player-${n}-aaaaaaaaaaaa`,
  secret: `secret-${n}-bbbbbbbbbbbbbbbbbbbb`,
});
const call = (op: string, body: Record<string, unknown>) => handle(db, op, body);
const lap = (track: string, time: number) => ({
  series: 'premier',
  track,
  time,
  day: '2026-12-09',
  source: 'quick',
  difficulty: 'pro',
});

describe('crew boards server', () => {
  it('registers players, makes a crew and lets a friend join by code', async () => {
    await call('hello', { ...who(1), name: 'Nolan', face: 3 });
    await call('hello', { ...who(2), name: 'Darian', face: 9 });
    const crew = (await call('create-crew', { ...who(1), name: 'Friday Night' })) as Board;
    expect(crew.code).toMatch(/^[A-Z2-9]{6}$/);
    const joined = (await call('join-crew', { ...who(2), code: crew.code.toLowerCase() })) as Board;
    expect(joined.members.map((m) => m.name).sort()).toEqual(['Darian', 'Nolan']);
  });

  it('refuses a wrong secret and a made-up code', async () => {
    await call('hello', { ...who(1), name: 'Nolan' });
    await expect(
      call('hello', { id: who(1).id, secret: 'x'.repeat(30), name: 'Hacker' }),
    ).rejects.toThrow(ApiError);
    await expect(call('join-crew', { ...who(1), code: 'ZZZZZZ' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('ranks the crew by Skill and keeps the fastest lap per track, with record news', async () => {
    await call('hello', { ...who(1), name: 'Nolan' });
    await call('hello', { ...who(2), name: 'Darian' });
    const { code } = (await call('create-crew', { ...who(1), name: 'Crew' })) as Board;
    await call('join-crew', { ...who(2), code });
    const first = (await call('sync', {
      ...who(2),
      areas: { superspeedway: 96, short: 80 },
      races: 12,
      laps: [lap('lone-pine', 21.45)],
    })) as { records: { beat: unknown }[] };
    expect(first.records).toHaveLength(1);
    expect(first.records[0]?.beat).toBeNull();
    const second = (await call('sync', {
      ...who(1),
      areas: { short: 92, intermediate: 80 },
      races: 30,
      laps: [lap('lone-pine', 21.38), lap('red-mesa', 1)],
    })) as { records: { beat: { name: string; time: number } | null }[] };
    expect(second.records[0]?.beat).toEqual({ name: 'Darian', time: 21.45 });
    // Darian improves but stays behind: his best moves, no crew record.
    const third = (await call('sync', {
      ...who(2),
      areas: { superspeedway: 96, short: 80 },
      laps: [lap('lone-pine', 21.4)],
    })) as {
      records: unknown[];
    };
    expect(third.records).toEqual([]);
    const { boards } = (await call('board', who(1))) as { boards: Board[] };
    const b = boards[0] as Board;
    expect(b.members.map((m) => [m.name, m.overall])).toEqual([
      ['Darian', 88],
      ['Nolan', 86],
    ]);
    expect(b.laps.map((l) => [l.track, l.time, l.name])).toEqual([
      ['lone-pine', 21.38, 'Nolan'],
      ['lone-pine', 21.4, 'Darian'],
    ]);
  });

  it('caps crews per player', async () => {
    await call('hello', { ...who(1), name: 'Nolan' });
    for (let i = 0; i < 5; i++) await call('create-crew', { ...who(1), name: `C${i}` });
    await expect(call('create-crew', { ...who(1), name: 'One more' })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('weekly crew race', () => {
  const NOW = Date.UTC(2026, 11, 9, 16);
  const callAt = (op: string, body: Record<string, unknown>, now = NOW) =>
    handle(db, op, body, Math.random, now);
  const run = (n: number, week: number, finish: number, bestLap: number, tries = 1) =>
    callAt('week', { ...who(n), week, finish, field: 20, bestLap, tries });

  it('keeps each player’s best finish this week, best lap breaking ties, per crew', async () => {
    const { weekIndex } = await import('../src/online/week');
    const week = weekIndex(NOW);
    await callAt('hello', { ...who(1), name: 'Nolan' });
    await callAt('hello', { ...who(2), name: 'Darian' });
    const { code } = (await callAt('create-crew', { ...who(1), name: 'Crew' })) as Board;
    await callAt('join-crew', { ...who(2), code });
    await run(1, week, 4, 21.6, 1);
    await run(1, week, 6, 21.2, 2); // worse finish: kept P4
    await run(2, week, 4, 21.5, 1); // same finish, faster lap: ahead
    const { boards } = (await run(1, week, 4, 21.7, 3)) as { boards: Board[] };
    const rows = boards[0]?.week.rows ?? [];
    expect(rows.map((r) => [r.name, r.finish, r.bestLap, r.tries])).toEqual([
      ['Darian', 4, 21.5, 1],
      ['Nolan', 4, 21.6, 3],
    ]);
    // Next week: the board starts empty and last week's winner shows.
    const later = (await callAt('board', who(1), NOW + 7 * 24 * 3600 * 1000)) as {
      boards: Board[];
    };
    expect(later.boards[0]?.week.rows).toEqual([]);
    expect(later.boards[0]?.week.last?.name).toBe('Darian');
  });

  it('refuses an old week and a made-up result', async () => {
    const { weekIndex } = await import('../src/online/week');
    const week = weekIndex(NOW);
    await callAt('hello', { ...who(1), name: 'Nolan' });
    await expect(run(1, week - 1, 1, 21)).rejects.toMatchObject({ status: 409 });
    await expect(run(1, week, 0, 21)).rejects.toMatchObject({ status: 400 });
    await expect(run(1, week, 25, 21)).rejects.toMatchObject({ status: 400 });
    await expect(run(1, week, 1, 1)).rejects.toMatchObject({ status: 400 });
  });

  it('keeps the race log and reads it back as pace by track', async () => {
    const run = {
      v: 1,
      day: '2026-12-11',
      track: 'lone-pine',
      series: 'premier',
      level: 'legend',
      where: 'quick',
      laps: 10,
      field: 20,
      start: 12,
      finish: 1,
      time: 240,
      best: 23.1,
      avg: 23.6,
      lapTimes: [23.9, 23.1],
      fieldBest: 23.5,
      fieldMid: 23.9,
      margin: -4.2,
      cautions: 0,
      contacts: 2,
      damage: 3,
      cars: [{ place: 2, stars: 4, best: 23.5, avg: 23.8, gap: 4.2 }],
      drive: {
        sectors: 2,
        v: [50, 30],
        d: [1, -2],
        gas: [1, 0.4],
        brake: [0, 0.3],
        aiV: [50, 28],
        turns: [{ you: 30, ai: 28, brakeAt: 40 }],
        gasShare: 0.7,
        coastShare: 0.1,
        brakeShare: 0.2,
        slide: 1.5,
        grass: 0,
        walls: 0,
        places: [12, 5, 1],
        fps: 60,
        slow: 0,
      },
    };
    // Posted lap by lap under one id: the last copy is the one kept.
    await call('run', {
      device: who(1).id,
      run: { ...run, id: 'r-abc-1', state: 'live', best: 24 },
    });
    await call('run', { device: who(1).id, run: { ...run, id: 'r-abc-1', state: 'done' } });
    await call('run', {
      device: who(2).id,
      run: { ...run, id: 'r-abc-2', state: 'quit', best: 23.3, finish: 3, margin: 2 },
    });
    await expect(
      call('run', { device: who(1).id, run: { ...run, track: 'Not A Slug!' } }),
    ).rejects.toThrow(ApiError);
    const pace = (await call('pace', {})) as {
      count: number;
      table: { track: string; level: string; runs: number; vsBest: number }[];
    };
    expect(pace.count).toBe(2);
    expect(pace.table).toEqual([
      expect.objectContaining({
        track: 'lone-pine',
        level: 'legend',
        runs: 2,
        vsBest: -0.3,
        // Margin and finish count finished races only.
        margin: -4.2,
        finish: 1,
        gas: 0.7,
        turns: 2,
      }),
    ]);
  });
});

describe('the server function', () => {
  it('loads no game code at run time: its imports are spelled with .js and run-log only imports types', async () => {
    const { readFileSync } = await import('node:fs');
    const imports = (file: string) =>
      [
        ...readFileSync(file, 'utf8').matchAll(/^import (type )?[^;]*? from '(\.[^']*)';/gms),
      ].filter((m) => !m[1]);
    expect(imports('src/chase/run-log.ts')).toEqual([]);
    for (const file of [
      'api/chase.ts',
      'src/online/server.ts',
      'src/online/shared.ts',
      'src/online/week.ts',
    ])
      for (const m of imports(file)) expect(m[2]).toMatch(/\.js$/);
  });
});
