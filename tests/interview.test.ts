import { describe, expect, it } from 'vitest';
import {
  answerEffects,
  applyAnswer,
  INTERVIEW,
  interviewFor,
  interviewKind,
  type InterviewContext,
} from '../src/career/interview';
import { FANS, newFans } from '../src/career/fans';
import { answerInterview, finishRace, newCareer, raceSetup } from '../src/career/career';
import { migrateCareer } from '../src/game/career-save';
import { runBotRace } from '../src/sim';

const quiet: InterviewContext = {
  position: 14,
  start: 12,
  out: false,
  wrecked: [],
  newRivals: [],
  beatRivals: [],
  streak: 0,
  track: 'Sunflower Speedway',
};

describe('post-race interviews', () => {
  it('asks only after a big moment, the biggest first', () => {
    expect(interviewKind(quiet)).toBeNull();
    expect(interviewKind({ ...quiet, position: 1 })?.kind).toBe('win');
    expect(interviewKind({ ...quiet, position: 1, newRivals: ['24'] })).toEqual({
      kind: 'wrecker',
      rival: '24',
    });
    expect(interviewKind({ ...quiet, out: true, streak: -1 })?.kind).toBe('wrecked');
    expect(interviewKind({ ...quiet, out: true, streak: -2 })?.kind).toBe('cold');
    expect(interviewKind({ ...quiet, position: 8, streak: 3 })?.kind).toBe('hot');
    expect(interviewKind({ ...quiet, position: 8, streak: 4 })).toBeNull();
    expect(interviewKind({ ...quiet, position: 9, start: 9 + INTERVIEW.chargeSpots })?.kind).toBe(
      'charge',
    );
    expect(interviewKind({ ...quiet, beatRivals: ['7'] })).toEqual({ kind: 'rival', rival: '7' });
  });

  it('picks the same reporter and question for the same seed', () => {
    const a = interviewFor({ ...quiet, position: 1 }, 99);
    const b = interviewFor({ ...quiet, position: 1 }, 99);
    expect(a).toEqual(b);
    expect(a?.answers).toHaveLength(3);
    expect(a?.question).toBeTruthy();
    const w = interviewFor({ ...quiet, newRivals: ['24'] }, 5);
    expect(w?.question).toContain('#24');
  });

  it('moves fans, rep and the rival with the answer', () => {
    const iv = interviewFor({ ...quiet, newRivals: ['24'] }, 5);
    if (!iv) throw new Error('no interview');
    const start = { ...newFans(), rivals: [{ num: '24', races: FANS.rivalRaces }] };
    const [sorry, , villain] = iv.answers;
    if (!sorry || !villain) throw new Error('no answers');
    const cooled = applyAnswer(start, iv, sorry);
    expect(cooled.rivals).toEqual([]);
    expect(cooled.rep).toBe(start.rep + sorry.rep);
    const heated = applyAnswer(start, iv, villain);
    expect(heated.rivals[0]?.races).toBe(FANS.rivalRaces + INTERVIEW.heatRaces);
    expect(heated.fans).toBe(start.fans + villain.fans);
    expect(answerEffects(villain, '24')).toContain('#24 stays a rival');
  });

  it('saves the interview with the career until it is answered', () => {
    let c = newCareer(7, 'rookie', 'short');
    let asked = 0;
    for (let i = 0; i < 6; i++) {
      const setup = raceSetup(c);
      if (!setup) break;
      const bot = runBotRace(setup.config, 3000);
      c = finishRace(c, bot.race, setup.goal).career;
      if (c.interview) {
        asked++;
        const fans = c.fans.fans;
        const done = answerInterview(c, 2);
        if (!done) throw new Error('nothing to answer');
        expect(done.career.interview).toBeNull();
        expect(done.career.fans.fans).toBe(Math.max(0, fans + (c.interview.answers[2]?.fans ?? 0)));
        c = done.career;
      }
    }
    expect(asked).toBeGreaterThan(0);
    expect(answerInterview(c, 0)).toBeNull();
  }, 120_000);

  it('drops the fan zone from old saves', () => {
    const c = newCareer(7, 'pro', 'short');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = JSON.parse(JSON.stringify(c)) as Record<string, any>;
    old.version = 10;
    old.shop.facilities.fanZone = 4;
    old.shop.wear.fanZone = 0.2;
    old.shop.upgradedIn.fanZone = 1;
    old.teamShops = { 'tour/x': JSON.parse(JSON.stringify(old.shop)) };
    delete old.interview;
    delete old.fans.streak;
    const back = migrateCareer(old);
    expect(back).not.toBeNull();
    expect(back?.shop.facilities).not.toHaveProperty('fanZone');
    expect(back?.shop.wear).not.toHaveProperty('fanZone');
    expect(back?.teamShops['tour/x']?.facilities).not.toHaveProperty('fanZone');
    expect(back?.fans.streak).toBe(0);
    expect(back?.interview).toBeNull();
  });
});
