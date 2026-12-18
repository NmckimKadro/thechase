import { describe, expect, it } from 'vitest';
import {
  aiBalance,
  BALANCE,
  balanceBase,
  crewCall,
  crewError,
  crewQuality,
  feelWords,
  idealFor,
  noteAfter,
  radioCall,
  readLevel,
  weatherFor,
} from '../src/career/balance';
import { balanceView, finishRace, newCareer, pickBalance, raceSetup } from '../src/career/career';
import { runBotRace } from '../src/sim';
import {
  adjustSetup,
  aiEntry,
  balanceGrip,
  balanceSpeed,
  canAdjust,
  chaseTrack,
  createChaseRace,
  stepChase,
} from '../src/chase/sim';
import { TRACKS } from '../src/data/tracks';
import { balanceNote } from '../src/ui/balance';

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

const best = { chiefStars: 5, specialist: true, team: 10, driver: 100 };
const worst = { chiefStars: 0.5, specialist: false, team: 1, driver: 40 };

describe('tight or loose', () => {
  it('gives each track an ideal per series, fixed for the career', () => {
    const all = TRACKS.map((t) => balanceBase(9, 'premier', t.id));
    expect(all.every((b) => Math.abs(b) <= BALANCE.base)).toBe(true);
    expect(new Set(all).size).toBeGreaterThan(5);
    expect(balanceBase(9, 'premier', 'lone-pine')).toBe(balanceBase(9, 'premier', 'lone-pine'));
  });

  it('moves the ideal with the weather: hot is tighter', () => {
    const ws = Array.from({ length: 200 }, (_, i) => weatherFor(i * 7919));
    expect(Math.min(...ws)).toBe(-2);
    expect(Math.max(...ws)).toBe(2);
    expect(idealFor(1, -2)).toBe(-1);
    expect(idealFor(8, 2)).toBe(8);
  });

  it('never makes the crew certain, even the best crew with a 100 rating', () => {
    expect(crewQuality(best)).toBe(1);
    expect(crewError(best)).toBe(1);
    expect(crewError(worst)).toBe(3);
    let exact = 0;
    for (let s = 0; s < 300; s++) {
      const c = crewCall(s * 31, 'premier/lone-pine', 2, 0, best);
      expect(Math.abs(c.at - 2)).toBeLessThanOrEqual(1);
      expect(c.hi - c.lo).toBe(2);
      if (c.at === 2) exact++;
    }
    // About a third of the time the best crew's first guess is right on.
    expect(exact).toBeGreaterThan(60);
    expect(exact).toBeLessThan(150);
  });

  it('lets only a good chief allow for the weather', () => {
    expect(crewCall(5, 'k', 0, 2, { ...best }).weather).toBe(true);
    expect(crewCall(5, 'k', 0, 2, { ...worst }).weather).toBe(false);
  });

  it('reads the car sharper with a better rating and chief', () => {
    expect(readLevel(40, 1)).toBe(0);
    expect(readLevel(70, 1)).toBe(1);
    expect(readLevel(90, 1)).toBe(2);
    expect(readLevel(70, 4.5)).toBe(2);
    expect(radioCall(2, 0)).toBe('Car feels loose.');
    expect(radioCall(-1, 1)).toBe("Car's a little tight in the middle.");
    expect(radioCall(-3, 2)).toBe('3 rounds tight in the middle.');
    expect(radioCall(0, 2)).toBe('Car is dialed in. Leave it.');
  });

  it('puts better AI teams closer', () => {
    const avg = (team: number) => {
      let s = 0;
      for (let i = 0; i < 400; i++) s += Math.abs(aiBalance(team, 3.5, (i + 0.5) / 400));
      return s / 400;
    };
    expect(avg(10)).toBeLessThan(avg(2));
  });

  it('costs grip and speed by the miss, flat near the ideal', () => {
    expect(balanceGrip(null)).toBe(1);
    expect(balanceGrip(0)).toBe(1);
    expect(1 - balanceGrip(1)).toBeLessThan(0.003);
    expect(1 - balanceGrip(4)).toBeGreaterThan(0.02);
    expect(balanceGrip(-4)).toBe(balanceGrip(4));
    expect(balanceSpeed(8)).toBeLessThan(1);
  });

  it('notes where the setup ended and how it felt', () => {
    const n = noteAfter(2, -1, 0, -1);
    expect(n).toEqual({ start: 2, end: 1, feel: 1, weather: -1 });
    expect(feelWords(n.feel)).toBe('a round loose');
    expect(balanceNote({ start: 2, end: 1, feel: 1, words: '' })).toBe(
      'Setup +2 to +1: a round loose at the flag.',
    );
  });
});

describe('tight or loose in the race', () => {
  const race = (balance: number) =>
    createChaseRace({
      track: chaseTrack(must(TRACKS[0]), 1),
      seed: 4,
      laps: 6,
      entries: [aiEntry('1', 3, 0, 'legend'), { num: '88', skill: 0.985, pace: 1, balance }],
      playerSlot: 1,
    });

  it('radios how the car feels after two laps', () => {
    const r = race(3);
    let felt: number | null = null;
    for (let i = 0; i < 60 * 200 && felt === null && !r.over; i++) {
      stepChase(r, null);
      for (const e of r.events) if (e.type === 'feel') felt = e.feel;
      r.events.length = 0;
    }
    expect(felt).toBe(3);
    expect(r.player.lap).toBe(2);
  });

  it('allows two rounds of change under a caution, and none under green', () => {
    const r = race(3);
    for (let i = 0; i < 60 * 8; i++) stepChase(r, null);
    expect(canAdjust(r)).toBe(false);
    expect(adjustSetup(r, -1)).toBe(false);
    r.caution = 2;
    r.stats.cautions = 1;
    expect(canAdjust(r)).toBe(true);
    expect(adjustSetup(r, -1)).toBe(true);
    expect(adjustSetup(r, -1)).toBe(true);
    expect(adjustSetup(r, -1)).toBe(false);
    expect(adjustSetup(r, 1)).toBe(true);
    expect(r.player.balance).toBe(2);
    expect(r.adjusted).toBe(-1);
  });
});

describe('tight or loose in a career', () => {
  it('is on Legend only and goes into the race', () => {
    expect(balanceView(newCareer(5, 'pro', 'short'))).toBeNull();
    const c = newCareer(5, 'legend', 'short');
    const v = must(balanceView(c));
    expect(v.pick).toBe(v.crew.at);
    const picked = pickBalance(c, v.crew.at + 2);
    expect(must(balanceView(picked)).pick).toBe(Math.min(8, v.crew.at + 2));
    const setup = must(raceSetup(picked));
    expect(setup.config.balance?.setting).toBe(Math.min(8, v.crew.at + 2));
    expect(setup.config.setup).toBeUndefined();
    expect(must(setup.config.aiTraits).every((t) => t.balance !== undefined)).toBe(true);
    expect(must(raceSetup(newCareer(5, 'pro', 'short'))).config.balance).toBeUndefined();
  });

  it('writes the race into the notebook and the results', () => {
    const c = newCareer(5, 'legend', 'short');
    const v = must(balanceView(c));
    const setup = must(raceSetup(c));
    const miss = must(setup.config.balance).miss;
    const bot = runBotRace(setup.config, 400);
    const { career, report } = finishRace(c, bot.race, setup.goal, -1);
    expect(report.balance).toEqual({
      start: v.pick,
      end: v.pick - 1,
      feel: miss - 1,
      words: feelWords(miss - 1),
    });
    expect(career.balanceBook?.[v.key]?.end).toBe(v.pick - 1);
    expect(must(balanceView(career)).key).not.toBe(v.key);
  });
});
