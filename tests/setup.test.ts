import { describe, expect, it } from 'vitest';
import {
  aiSetupStep,
  chiefQuality,
  createRace,
  grooveSide,
  setupFactor,
  setupMatters,
  step,
  turnLimit,
  playerCar,
} from '../src/sim';
import { trackById } from '../src/data/tracks';
import {
  laneBars,
  packLine,
  pctText,
  setupAdvice,
  setupLabel,
  stepSetup,
  suggestedStep,
} from '../src/ui/setup';
import { newCareer, pickSetup, raceSetup } from '../src/career/career';
import { chiefSetup, starterChief } from '../src/career/crew-chief';
import { teamStrength } from '../src/data/team-strengths';

describe('setupFactor', () => {
  it('is neutral when balanced', () => {
    for (let l = 0; l < 3; l++) expect(setupFactor(3, l, { step: 0, quality: 0 })).toBe(1);
  });

  it('a 5-star chief helps your side and costs the far side nothing', () => {
    const s = { step: -2, quality: 1 };
    expect(setupFactor(3, 0, s)).toBeCloseTo(1.012);
    expect(setupFactor(3, 1, s)).toBeCloseTo(1.006);
    expect(setupFactor(3, 2, s)).toBe(1);
  });

  it('a half-star chief helps a little and hurts the far side a lot', () => {
    const s = { step: -2, quality: 0 };
    expect(setupFactor(3, 0, s)).toBeCloseTo(1.006);
    expect(setupFactor(3, 1, s)).toBeCloseTo(1.003);
    expect(setupFactor(3, 2, s)).toBeCloseTo(0.96);
  });

  it('mirrors for high setups', () => {
    const lo = setupFactor(4, 0, { step: -1, quality: 0.5 });
    const hi = setupFactor(4, 3, { step: 1, quality: 0.5 });
    expect(hi).toBeCloseTo(lo);
  });

  it('chief quality runs half a star to 5', () => {
    expect(chiefQuality(0.5)).toBe(0);
    expect(chiefQuality(5)).toBe(1);
    expect(chiefQuality(2.75)).toBeCloseTo(0.5);
  });
});

describe('track setups', () => {
  it('no setups on superspeedways', () => {
    const t = trackById('thunder-flats');
    expect(setupMatters(t)).toBe(false);
    expect(aiSetupStep(t, 0, 40)).toBe(0);
  });

  it('knows which side the groove is on', () => {
    expect(grooveSide(trackById('windy-city'))).toBe(1);
    expect(grooveSide(trackById('music-city'))).toBe(-1);
  });

  it('the front of the grid sets up for the groove, the back splits', () => {
    const t = trackById('windy-city');
    expect(aiSetupStep(t, 0, 30)).toBe(1);
    expect(aiSetupStep(t, 15, 30)).toBe(0);
    const back = [24, 25, 26, 27].map((i) => aiSetupStep(t, i, 30));
    expect(back).toContain(-1);
    expect(back).toContain(1);
  });

  it('AI cars set up for a side run that side', () => {
    const t = trackById('windy-city');
    const race = createRace({
      seed: 7,
      difficulty: 'pro',
      fieldSize: 30,
      laps: 3,
      playerSlot: 15,
      track: t,
    });
    const front = race.cars[0];
    expect(front?.setup).toBe(1);
    expect(front?.preferredLane).toBe(t.lanes - 1);
  });

  it("the player's setup changes the turn limit by lane", () => {
    const t = trackById('music-city');
    const make = (s: number) =>
      createRace({
        seed: 3,
        difficulty: 'pro',
        fieldSize: 10,
        laps: 3,
        playerSlot: 0,
        track: t,
        setup: { step: s, quality: 0 },
      });
    const a = make(0);
    const b = make(2);
    for (const r of [a, b]) {
      const p = playerCar(r);
      p.lane = 0;
      p.s = t.length * 0.3;
    }
    // More high with a half-star chief: the bottom lane is much slower.
    const pa = playerCar(a);
    const pb = playerCar(b);
    pa.s = pb.s = a.track.length - 1;
    expect(
      turnLimit(b, { ...pb, s: 0, lane: 0 }) / turnLimit(a, { ...pa, s: 0, lane: 0 }),
    ).toBeLessThan(1);
    // And it replays the same.
    step(b);
    expect(b.config.setup).toEqual({ step: 2, quality: 0 });
  });
});

describe('setup words', () => {
  it('labels and steps', () => {
    expect(setupLabel(-2)).toBe('More low');
    expect(stepSetup(2, 1)).toBe(2);
    expect(stepSetup(-1, -1)).toBe(-2);
    expect(pctText(-4)).toBe('−4.0%');
    expect(pctText(0.04)).toBe('Even');
  });

  it('lane bars run top to bottom and mark the groove (not on Legend)', () => {
    const t = trackById('windy-city');
    const bars = laneBars(t, -2, 0.5, 'pro');
    expect(bars[0]?.lane).toBe('Top');
    expect(bars[0]?.groove).toBe(true);
    expect(bars[0]?.pct).toBeCloseTo(-4);
    expect(laneBars(t, -2, 0.5, 'legend').some((b) => b.groove)).toBe(false);
  });

  it('suggests by starting spot: lean in up front, the other way from the back', () => {
    const t = trackById('windy-city');
    expect(suggestedStep(t, 1, 30)).toBe(2);
    expect(suggestedStep(t, 15, 30)).toBe(1);
    expect(suggestedStep(t, 28, 30)).toBe(-1);
  });

  it('the chief warns when a setup ruins a lane', () => {
    const t = trackById('windy-city');
    expect(setupAdvice(t, 18, 30, -2, 0.5, 'Bud')).toMatch(/handful in the top lane/);
    expect(setupAdvice(t, 1, 30, 2, 5, 'Rosa')).toMatch(/More high is the call up front/);
    expect(packLine(t)).toMatch(/up front set up high/);
  });
});

describe('career setup', () => {
  it('the pick goes into the next race with the chief', () => {
    let c = newCareer(42, 'pro', 'short');
    c = pickSetup(c, -2);
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race');
    if (setupMatters(setup.track)) {
      expect(setup.config.setup?.step).toBe(-2);
      expect(setup.config.setup?.quality).toBe(0);
    } else {
      expect(setup.config.setup).toBeUndefined();
    }
    expect(pickSetup(c, 9).setupPick).toBe(2);
  });

  it("a chief's specialty track runs faster", () => {
    const chief = { ...starterChief(1), specialty: 'short' as const };
    expect(chiefSetup(chief, 'short').speed).toBeGreaterThan(
      chiefSetup(chief, 'intermediate').speed,
    );
  });

  it('teams have track-type strengths', () => {
    expect(teamStrength('7/11 Racing', 'superspeedway')).toBe(1);
    expect(teamStrength('Nobody Racing', 'short')).toBe(0);
  });
});
