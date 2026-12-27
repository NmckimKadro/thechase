import { describe, expect, it } from 'vitest';
import { plainRace } from './race-helper';
import { trackById } from '../src/data/tracks';
import {
  addRace,
  bestArea,
  newSkill,
  raceScores,
  skillOverall,
  SKILL,
  type PersonalLap,
} from '../src/skill/skill';
import { loadSkill, saveSkill } from '../src/game/skill-save';
import { bestBanner, skillNote } from '../src/ui/skill-words';

const track = trackById('lone-pine');
const bot = (difficulty: 'rookie' | 'pro' | 'legend', seed = 700) =>
  plainRace({ seed, difficulty, fieldSize: 12, laps: 6, playerSlot: 6, track });

describe('skill profile', () => {
  it('times the field: the best green lap by any other car', () => {
    const race = bot('pro');
    expect(race.stats.fieldBest).toBeGreaterThan(race.stats.bestLap * 0.9);
    expect(race.stats.fieldBest).toBeLessThan(race.stats.bestLap * 1.1);
  });

  // Eight whole races: room for a slow CI machine.
  it('scores a race per area it can judge, 1 to 100', { timeout: 30_000 }, () => {
    const all = Array.from({ length: 8 }, (_, i) => raceScores(bot('pro', 700 + i)));
    // One race can go badly, so the level is the average of eight.
    const average = all.reduce((sum, s) => sum + (s.intermediate ?? 0), 0) / all.length;
    expect(average).toBeGreaterThan(40);
    for (const s of all) {
      expect(s.short).toBeUndefined();
      for (const v of Object.values(s)) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  it('caps by difficulty and never lets an easier race pull you down', () => {
    const race = bot('rookie');
    let p = newSkill();
    for (let i = 0; i < 10; i++) p = addRace(p, race, 'quick', 'premier', '2026-12-09').profile;
    for (const a of Object.values(p.areas)) expect(a?.rating).toBeLessThanOrEqual(SKILL.cap.rookie);
    // Rated 95 from Legend: Rookie races leave it alone.
    const high = { ...p, areas: { ...p.areas, intermediate: { rating: 95, races: 9 } } };
    const after = addRace(high, race, 'quick', 'premier', '2026-12-09').profile;
    expect(after.areas.intermediate?.rating).toBe(95);
    expect(after.races).toBe(high.races + 1);
  });

  it('keeps personal best laps from Pro and Legend races only', () => {
    const rookie = addRace(newSkill(), bot('rookie'), 'quick', 'premier', '2026-12-09');
    expect(rookie.profile.laps).toEqual({});
    const first = addRace(newSkill(), bot('pro'), 'career', 'truck', '2026-12-09');
    expect(first.profile.laps['truck:lone-pine']?.where).toBe('career');
    expect(first.newBest?.old).toBe(0);
    expect(bestBanner(first, 'Sunflower Speedway')).toBeNull();
    const slower = {
      ...first.profile,
      laps: {
        'truck:lone-pine': { ...(first.profile.laps['truck:lone-pine'] as PersonalLap), time: 99 },
      },
    };
    const beat = addRace(slower, bot('pro'), 'career', 'truck', '2026-12-10');
    expect(bestBanner(beat, 'Sunflower Speedway')?.title).toBe('New personal best');
  });

  it('gives an overall, a best area and a note', () => {
    const c = addRace(newSkill(), bot('pro'), 'quick', 'premier', '2026-12-09');
    expect(skillOverall(newSkill())).toBe(0);
    expect(skillOverall(c.profile)).toBeGreaterThan(0);
    expect(bestArea(c.profile)).not.toBeNull();
    expect(skillNote(c)).toMatch(/^Skill \d+\. Your first rated race\.$/);
  });

  it('saves and loads, dropping bad fields', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const c = addRace(newSkill(), bot('pro'), 'quick', 'premier', '2026-12-09').profile;
    saveSkill(store, c);
    expect(loadSkill(store)).toEqual(c);
    data.set(
      'thechase.skill.v1',
      JSON.stringify({ races: 'x', areas: { short: { rating: 500, races: 1 } } }),
    );
    expect(loadSkill(store)).toEqual(newSkill());
  });
});
