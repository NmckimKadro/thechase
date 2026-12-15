import { describe, expect, it } from 'vitest';
import {
  aiTune,
  hintWidth,
  noteAfter,
  setupHint,
  setupTarget,
  tuneScore,
} from '../src/career/setup-number';
import {
  finishRace,
  newCareer,
  pickSetupNumber,
  raceSetup,
  setupNumberView,
} from '../src/career/career';
import { runBotRace } from '../src/sim';
import { createChaseRace, tuneGrip, tuneSpeed, aiEntry, chaseTrack } from '../src/chase/sim';
import { TRACKS } from '../src/data/tracks';

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

const crew = (chiefStars: number, specialist = false) => ({
  chiefStars,
  specialist,
  team: 5.5,
  driver: 70,
});

describe('setup number', () => {
  it('is fixed per career, series and track, and differs between series', () => {
    expect(setupTarget(9, 'premier', 'lone-pine')).toBe(setupTarget(9, 'premier', 'lone-pine'));
    const t = setupTarget(9, 'premier', 'lone-pine');
    expect(t).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThanOrEqual(500);
    const all = TRACKS.map((tr) => setupTarget(9, 'regional', tr.id));
    expect(Math.max(...all)).toBeLessThanOrEqual(100);
    expect(new Set(all).size).toBeGreaterThan(8);
  });

  it('narrows with the chief, the specialty, the team and the driver', () => {
    // Nolan's examples on the Premier's 0 to 500: weak 150, 5 stars 30, a specialist about 4.
    expect(hintWidth(crew(0.5), 500)).toBe(150);
    expect(hintWidth(crew(5), 500)).toBe(30);
    expect(hintWidth(crew(5, true), 500)).toBeLessThanOrEqual(5);
    expect(hintWidth({ ...crew(3), team: 10, driver: 100 }, 500)).toBeLessThan(
      hintWidth({ ...crew(3), team: 1, driver: 40 }, 500),
    );
    expect(hintWidth(crew(5, true), 100)).toBe(2);
  });

  it('always holds the number in the range', () => {
    for (const tr of TRACKS)
      for (const stars of [0.5, 2, 5]) {
        const h = setupHint(3, 'national', tr.id, crew(stars));
        const n = setupTarget(3, 'national', tr.id);
        expect(h.lo).toBeLessThanOrEqual(n);
        expect(h.hi).toBeGreaterThanOrEqual(n);
        expect(h.lo).toBeGreaterThanOrEqual(0);
        expect(h.hi).toBeLessThanOrEqual(250);
      }
  });

  it('scores a guess by how close it is', () => {
    expect(tuneScore(234, 234, 500)).toBe(1);
    expect(tuneScore(232, 234, 500)).toBeGreaterThan(0.98);
    expect(tuneScore(232, 234, 500)).toBeLessThan(1);
    expect(tuneScore(120, 234, 500)).toBeLessThan(0.5);
    // Flat by the number: 1 off is all but the same car; 30 off is felt.
    expect(1 - tuneScore(233, 234, 500)).toBeLessThan(0.0001);
    expect(tuneScore(204, 234, 500)).toBeLessThan(0.97);
    expect(tuneScore(500, 0, 500)).toBe(0);
  });

  it('gives better AI teams better setups on average', () => {
    const avg = (team: number) => {
      let s = 0;
      for (let i = 0; i < 400; i++) s += aiTune(team, 3.5, 500, (i * 0.618) % 1, (i * 0.414) % 1);
      return s / 400;
    };
    expect(avg(9)).toBeGreaterThan(avg(2));
  });

  it('remembers a hit for good', () => {
    const a = noteAfter(undefined, 230, 234);
    expect(a).toEqual({ guess: 230, best: 4, known: false });
    const b = noteAfter(a, 234, 234);
    expect(b.known).toBe(true);
    expect(noteAfter(b, 100, 234).known).toBe(true);
  });

  it('slows a car that missed and leaves a hit alone', () => {
    expect(tuneGrip(undefined)).toBe(1);
    expect(tuneGrip(1)).toBe(1);
    expect(tuneGrip(0)).toBeLessThan(0.95);
    expect(tuneSpeed(0)).toBeLessThan(1);
    const t = chaseTrack(must(TRACKS[0]), 1);
    const r = createChaseRace({
      track: t,
      seed: 1,
      laps: 1,
      entries: [{ ...aiEntry('1', 3, 0, 'legend'), tune: 0.5 }, aiEntry('2', 3, 0, 'legend')],
      playerSlot: 1,
    });
    expect(must(r.cars[0]).gripMul).toBeCloseTo(tuneGrip(0.5));
  });
});

describe('setup number in a career', () => {
  it('is on Legend only and goes into the race', () => {
    expect(setupNumberView(newCareer(5, 'pro', 'short'))).toBeNull();
    const c = newCareer(5, 'legend', 'short');
    const v = must(setupNumberView(c));
    expect(v.range).toBe(100);
    expect(v.guess).toBe(Math.round((v.lo + v.hi) / 2));
    const picked = pickSetupNumber(c, v.lo);
    expect(must(setupNumberView(picked)).guess).toBe(v.lo);
    const setup = must(raceSetup(picked));
    expect(setup.config.tune).toBeGreaterThan(0);
    expect(setup.config.setup).toBeUndefined();
    expect(must(setup.config.aiTraits).every((t) => t.tune !== undefined)).toBe(true);
    expect(must(raceSetup(newCareer(5, 'pro', 'short'))).config.tune).toBeUndefined();
  });

  it('keeps a hit number for the track', () => {
    const c = newCareer(5, 'legend', 'short');
    const v = must(setupNumberView(c));
    const target = setupTarget(c.seed, 'regional', must(v.key.split('/')[1]));
    const exact = pickSetupNumber(c, target);
    const setup = must(raceSetup(exact));
    expect(setup.config.tune).toBe(1);
    const bot = runBotRace(setup.config, 400);
    const { career, report } = finishRace(exact, bot.race, setup.goal);
    expect(report.setupNumber).toEqual({ guess: target, words: 'Spot on', known: true });
    expect(career.setupBook?.[v.key]?.known).toBe(true);
  });
});
