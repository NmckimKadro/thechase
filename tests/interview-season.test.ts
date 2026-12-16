import { describe, expect, it } from 'vitest';
import {
  answerCash,
  comebackFor,
  COMEBACKS,
  INTERVIEW,
  interviewFor,
  interviewKind,
  preRaceInterview,
  type InterviewContext,
  type PointsNote,
} from '../src/career/interview';
import {
  answerInterview,
  askBeforeRace,
  bigWeekend,
  newCareer,
  pointsNote,
  preRaceFor,
  type Career,
} from '../src/career/career';
import { TRUCK_SERIES } from '../src/data/series';
import { REGIONAL_TOUR as TOUR } from '../src/data/tour';
import { newSeason, type Season } from '../src/career/season';
import { PLAYER } from '../src/data/roster';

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

/** A Truck season of `n` races with the player finishing at `at` (from 0) each time. */
function truckSeason(n: number, at: number): Season {
  const others = TRUCK_SERIES.drivers.map((d) => d.number);
  const order = [...others.slice(0, at), PLAYER.number, ...others.slice(at)];
  return {
    ...newSeason(TRUCK_SERIES, 1),
    results: Array.from({ length: n }, (_, i) => ({ round: i + 1, order, led: [] })),
  };
}

describe('interviews: the points and the season', () => {
  it('reads where you stand: the lead, the cutoff, the Chase, the end', () => {
    expect(pointsNote(TRUCK_SERIES, truckSeason(0, 0))).toBeNull();
    const lead = pointsNote(TRUCK_SERIES, truckSeason(3, 0));
    expect(lead).toMatchObject({ phase: 'regular', rank: 1, behind: 0, racesLeft: 7, cutoff: 10 });
    expect(lead?.lead).toBeGreaterThan(0);
    // Two races before the cutoff, 12th: out, behind the 10th place car.
    const bubble = pointsNote(TRUCK_SERIES, truckSeason(8, 11));
    expect(bubble).toMatchObject({ phase: 'cutoff', rank: 12, racesLeft: 2 });
    expect(bubble?.gap).toBeLessThan(0);
    expect(pointsNote(TRUCK_SERIES, truckSeason(10, 2))).toMatchObject({ phase: 'made', rank: 3 });
    expect(pointsNote(TRUCK_SERIES, truckSeason(10, 20))?.phase).toBe('missed');
    expect(pointsNote(TRUCK_SERIES, truckSeason(12, 0))).toMatchObject({
      phase: 'chase',
      rank: 1,
      racesLeft: 2,
    });
    expect(pointsNote(TRUCK_SERIES, truckSeason(12, 25))?.phase).toBe('out');
    expect(pointsNote(TRUCK_SERIES, truckSeason(14, 0))).toMatchObject({ phase: 'over', rank: 1 });
  });

  it('asks about the season at its end, and about a points story on a quiet day', () => {
    const over: PointsNote = {
      phase: 'over',
      rank: 1,
      behind: 0,
      lead: 0,
      racesLeft: 0,
      series: 'Truck Series',
    };
    expect(interviewKind({ ...quiet, position: 1, points: over })?.kind).toBe('season');
    const champ = interviewFor({ ...quiet, points: over }, 3);
    expect(champ?.question).toMatch(/champion|title/i);
    const out: PointsNote = {
      phase: 'cutoff',
      rank: 12,
      behind: 60,
      lead: 0,
      racesLeft: 2,
      cutoff: 10,
      gap: -8,
      series: 'Truck Series',
    };
    expect(interviewKind({ ...quiet, points: out })?.kind).toBe('points');
    expect(interviewFor({ ...quiet, points: out }, 4)?.question).toMatch(/Chase/);
    // Far from anything: still a quiet race.
    expect(interviewKind({ ...quiet, points: { ...out, gap: -80 } })).toBeNull();
  });

  it('brings back a bold quote after a bad day', () => {
    const quote = {
      text: 'Everybody else is racing for second.',
      tone: 'bold' as const,
      kind: 'win' as const,
      at: 4,
      track: 'x',
      ago: 1,
    };
    expect(interviewKind({ ...quiet, position: 25, quote })?.kind).toBe('callback');
    const iv = interviewFor({ ...quiet, position: 25, quote }, 2);
    expect(iv?.kind).toBe('callback');
    // Old news, or a calm quote: no callback.
    expect(interviewKind({ ...quiet, position: 25, quote: { ...quote, ago: 3 } })).toBeNull();
    expect(interviewKind({ ...quiet, position: 25, quote: { ...quote, tone: 'calm' } })).toBeNull();
    // Mentioned in a win's questions when it was backed up, some of the time.
    const asked = Array.from(
      { length: 30 },
      (_, i) => interviewFor({ ...quiet, position: 1, quote }, i)?.question ?? '',
    );
    expect(asked.some((q) => q.includes('racing for second'))).toBe(true);
  });

  it('marks the answers the owner and the sponsor care about, and pays them', () => {
    const iv = interviewFor({ ...quiet, position: 1 }, 1);
    const [calm, bold, fans] = iv?.answers ?? [];
    expect(calm?.owner).toBe(1);
    expect(bold?.tone).toBe('bold');
    expect(fans?.sponsor).toBe(1);
    if (!calm || !fans) throw new Error('no answers');
    expect(answerCash(calm, 2.4, 0).owner).toBe(Math.round(INTERVIEW.ownerCash * 2.4));
    expect(answerCash(fans, 1, 12).sponsor).toBe(3);
    expect(answerCash(fans, 1, 0).sponsor).toBe(0);
  });

  it('asks one question before a big weekend, once', () => {
    expect(bigWeekend(TRUCK_SERIES, truckSeason(0, 0))).toBe('opener');
    expect(bigWeekend(TRUCK_SERIES, truckSeason(9, 0))).toBe('cutoff');
    expect(bigWeekend(TRUCK_SERIES, truckSeason(10, 0))).toBe('chase');
    expect(bigWeekend(TRUCK_SERIES, truckSeason(13, 0))).toBe('finale');
    expect(bigWeekend(TRUCK_SERIES, truckSeason(5, 0))).toBeNull();
    expect(bigWeekend(TOUR, newSeason(TOUR, 1))).toBe('opener');
    const pre = preRaceInterview({ weekend: 'chase', track: 'Sunflower Speedway', year: 2 }, 1);
    expect(pre?.pre).toBe(true);
    expect(pre?.question).toMatch(/Chase|reset/);

    const c = newCareer(7, 'pro', 'short');
    expect(preRaceFor(c)?.pre).toBe(true);
    const asked = askBeforeRace(c);
    expect(asked.interview?.pre).toBe(true);
    expect(preRaceFor(asked)).toBeNull();
  });

  it('answering: cash, the headline, the quote, and a rival who fires back', () => {
    let c: Career = newCareer(7, 'pro', 'short');
    const iv = interviewFor({ ...quiet, newRivals: ['24'] }, 5);
    if (!iv) throw new Error('no interview');
    c = { ...c, interview: iv };
    const done = answerInterview(c, 2);
    expect(done?.career.news?.rival?.num).toBe('24');
    expect(COMEBACKS).toContain(done?.career.news?.rival?.text);
    expect(done?.career.lastQuote?.tone).toBe('bold');
    expect(done?.career.fans.rivals.find((r) => r.num === '24')?.heated).toBe(true);
    const calm = answerInterview(
      { ...c, interview: interviewFor({ ...quiet, position: 1 }, 1) },
      0,
    );
    expect(calm?.career.money).toBe(
      c.money + Math.max(1, Math.round(INTERVIEW.ownerCash * TOUR.pay)),
    );
    expect(calm?.effects).toContain('owner +');
    expect(calm?.career.news?.quote).toBeTruthy();
    expect(comebackFor(1)).toBe(comebackFor(1));
  });
});
