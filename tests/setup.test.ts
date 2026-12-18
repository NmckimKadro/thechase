import { describe, expect, it } from 'vitest';
import { chiefQuality, setupMatters } from '../src/sim';
import { setupGripAt } from '../src/chase/sim';
import { trackById } from '../src/data/tracks';
import {
  grooveSide,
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

describe('setup grip', () => {
  it('is neutral when balanced', () => {
    for (const up of [-1, 0, 1]) expect(setupGripAt(0, 0, up)).toBe(1);
  });

  it('helps the side it was built for and costs the other, less with a better chief', () => {
    expect(setupGripAt(-2, 1, -1)).toBeGreaterThan(setupGripAt(-2, 0, -1));
    expect(setupGripAt(-2, 0, -1)).toBeGreaterThan(1);
    expect(setupGripAt(-2, 0, 1)).toBeLessThan(setupGripAt(-2, 1, 1));
    expect(setupGripAt(-2, 1, 1)).toBeLessThan(1);
    expect(setupGripAt(-2, 0.5, 0)).toBe(1);
  });

  it('mirrors for high setups', () => {
    expect(setupGripAt(2, 0.4, 1)).toBeCloseTo(setupGripAt(-2, 0.4, -1));
    expect(setupGripAt(1, 0.4, -1)).toBeCloseTo(setupGripAt(-1, 0.4, 1));
  });

  it('chief quality runs half a star to 5', () => {
    expect(chiefQuality(0.5)).toBe(0);
    expect(chiefQuality(5)).toBe(1);
    expect(chiefQuality(2.75)).toBeCloseTo(0.5);
  });
});

describe('track setups', () => {
  it('no setups on superspeedways or road courses', () => {
    expect(setupMatters(trackById('lone-pine'))).toBe(true);
    expect(setupMatters({ kind: 'superspeedway' })).toBe(false);
    expect(setupMatters({ kind: 'intermediate', road: true })).toBe(false);
  });

  it('knows which side the quick line is on', () => {
    expect(grooveSide(trackById('windy-city'))).toBe(1);
    expect(grooveSide(trackById('lone-pine'))).toBe(-1);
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
    expect(bars[0]?.pct).toBeCloseTo((setupGripAt(-2, 0, 1) - 1) * 100);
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
    expect(packLine(t)).toMatch(/up by the wall/);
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
