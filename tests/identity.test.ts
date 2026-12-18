import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAREER_VERSION, newCareer, playerTeam, raceSetup } from '../src/career/career';
import { rookieBoard } from '../src/career/contracts';
import {
  cleanName,
  FACE_COUNT,
  faceLook,
  fullName,
  nameReady,
  randomIdentity,
  shortName,
  signingNews,
  starterTeam,
  stepFace,
} from '../src/career/identity';
import { migrateCareer } from '../src/game/career-save';
import { REGIONAL_TOUR, STARTER_TEAMS } from '../src/data/tour';
import { fieldOf } from '../src/sim';
import { DRIVERS } from '../src/data/roster';
import { CAREER_TOUR } from '../src/ui/career-tour';

describe('new career identity', () => {
  it('cleans typed names', () => {
    expect(cleanName('  Joe<script>')).toBe('Joescript');
    expect(cleanName("D'Angelo-Ray")).toBe("D'Angelo-Ray");
    expect(cleanName('Ana   María')).toBe('Ana María');
    expect(cleanName('Abcdefghijklmnopq').length).toBe(14);
    expect(nameReady({ first: 'Joe', last: ' ' })).toBe(false);
    expect(nameReady({ first: 'Joe', last: 'Mercer' })).toBe(true);
  });

  it('shows names, and "You" for careers from before names', () => {
    expect(shortName({ first: 'Joe', last: 'Mercer' })).toBe('J. Mercer');
    expect(fullName({ first: 'Joe', last: 'Mercer' })).toBe('Joe Mercer');
    expect(shortName({ first: '', last: '' })).toBe('You');
    expect(fullName({ first: '', last: '' })).toBe('You');
  });

  it('has faces that differ from their neighbors and wrap round', () => {
    expect(stepFace(0, -1)).toBe(FACE_COUNT - 1);
    expect(stepFace(FACE_COUNT - 1, 1)).toBe(0);
    const keys = new Set<string>();
    for (let i = 0; i < FACE_COUNT; i++) {
      keys.add(JSON.stringify(faceLook(i)));
      expect(faceLook(i)).not.toEqual(faceLook(stepFace(i, 1)));
    }
    expect(keys.size).toBe(FACE_COUNT);
  });

  it('draws the same random driver from the same seed, never a roster name', () => {
    expect(randomIdentity(5)).toEqual(randomIdentity(5));
    const roster = new Set(DRIVERS.map((d) => d.last));
    const offers = new Set(
      Array.from({ length: 200 }, (_, s) =>
        rookieBoard(s)
          .filter((r) => r.state === 'wants')
          .map((r) => r.teamId),
      ).flat(),
    );
    for (let s = 1; s < 200; s++) {
      const who = randomIdentity(s);
      expect(nameReady(who.name)).toBe(true);
      expect(roster.has(who.name.last)).toBe(false);
      expect(offers.has(who.teamId)).toBe(true);
    }
  });

  it('starts a career on a tour team that wants a rookie: its seat, shop, make and deal', () => {
    const row = rookieBoard(9).find((r) => r.state === 'wants');
    if (!row) throw new Error('no offer');
    const team = REGIONAL_TOUR.teams.find((t) => t.id === row.teamId);
    const c = newCareer(1, 'pro', 'short', {
      name: { first: 'Joe', last: 'Mercer' },
      face: 0,
      teamId: row.teamId,
      seasons: row.seasons,
    });
    expect(c.team).toBe(row.teamName);
    expect(c.number).toBe(team?.seat);
    expect(c.shop.facilities).toEqual(team?.facilities);
    expect(c.contract).toMatchObject({
      seriesId: 'regional',
      teamId: row.teamId,
      seasons: row.seasons,
    });
    expect(playerTeam(c).make).toBe(row.make);
    const setup = raceSetup(c);
    expect(setup && fieldOf(setup.config)).toBe(REGIONAL_TOUR.fieldSize);
  });

  it('gives every starter team the same number of shop levels', () => {
    const total = (id: string) => {
      const f = starterTeam(id).facilities;
      return f.engine + f.chassis + f.body;
    };
    for (const t of STARTER_TEAMS) expect(total(t.id)).toBe(8);
    expect(starterTeam('nope').id).toBe(STARTER_TEAMS[0]?.id);
  });

  it('starts the career with the picked name, face and team', () => {
    const team = STARTER_TEAMS[1];
    if (!team) throw new Error('no team');
    const c = newCareer(1, 'pro', 'short', {
      name: { first: ' Joe ', last: 'Mercer' },
      face: 7,
      teamId: team.id,
    });
    expect(c.name).toEqual({ first: 'Joe', last: 'Mercer' });
    expect(c.face).toBe(7);
    expect(c.team).toBe(team.name);
    expect(c.shop.facilities).toEqual(team.facilities);
  });

  it('writes the signing news', () => {
    const story = signingNews({
      name: { first: 'Joe', last: 'Mercer' },
      age: 19,
      teamName: 'Low Gap Speed',
      seriesName: 'Regional Stock Car Tour',
      number: '88',
      sponsor: 'Night Owl Coffee',
      opener: 'Bayshore 150',
    });
    expect(story[0]).toContain('Low Gap Speed has signed 19-year-old rookie Joe Mercer');
    expect(story[1]).toContain('Bayshore 150');
  });

  it('moves a version 2 save to version 3 without a name', () => {
    const c = newCareer(3, 'rookie', 'short');
    const old: Partial<typeof c> = { ...c };
    delete old.name;
    delete old.face;
    delete old.team;
    const up = migrateCareer({ ...old, version: 2 });
    expect(up?.version).toBe(CAREER_VERSION);
    expect(up?.name).toEqual({ first: '', last: '' });
    expect(up?.team).toBe('Cousin-in-Law Motorsports');
    expect(up?.contract.teamId).toBe('kettle-creek');
  });

  it('points every tour tip at something the screens draw', () => {
    const src = ['home-view.ts', 'hub-view.ts', 'screen-frame.ts']
      .map((f) => readFileSync(resolve(import.meta.dirname, '../src/game', f), 'utf8'))
      .join('\n');
    for (const step of CAREER_TOUR) {
      if (!step.target) continue;
      if (step.target.includes('data-tile')) expect(src).toContain('dataset.tile');
      else if (step.target.includes('data-panel')) {
        const name = /data-panel="(\w+)"/.exec(step.target)?.[1] ?? '';
        expect(src).toContain(`'${name}'`);
      } else {
        for (const cls of step.target.match(/\.[\w-]+/g) ?? []) expect(src).toContain(cls.slice(1));
      }
    }
  });
});
