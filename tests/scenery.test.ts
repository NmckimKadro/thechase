import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/data/tracks';
import { SCENE } from '../src/render/palette';
import { sceneFor } from '../src/render/scenery';

describe('scenery per track', () => {
  it('gives every track stands, a skyline and infield props', () => {
    for (const t of TRACKS) {
      const s = sceneFor(t);
      expect(s.infield.length).toBeGreaterThan(0);
      expect(s.standH).toBeGreaterThan(0);
      expect(s.standW).toBeLessThanOrEqual(s.standStep);
    }
  });

  it('lights the towers at dusk and night, not by day', () => {
    for (const t of TRACKS) expect(sceneFor(t).lit).toBe(t.scenery !== 'day');
  });

  it('builds bigger stands at bigger tracks', () => {
    const h = (kind: string) =>
      Math.max(...TRACKS.filter((t) => t.kind === kind).map((t) => sceneFor(t).standH));
    expect(h('short')).toBeLessThan(h('intermediate'));
    expect(h('intermediate')).toBeLessThan(h('superspeedway'));
  });

  it('keeps the dusk colors the prototype oval was tuned with', () => {
    const lonePine = TRACKS.find((t) => t.id === 'lone-pine');
    expect(lonePine).toBeDefined();
    if (!lonePine) return;
    const s = sceneFor(lonePine);
    expect(s.grass).toBe(SCENE.grass);
    expect(s.asphalt).toBe(SCENE.asphalt);
  });

  it('gives tracks of the same kind their own look', () => {
    const looks = new Set(TRACKS.map((t) => `${sceneFor(t).horizon}|${t.scenery}|${t.kind}`));
    expect(looks.size).toBe(TRACKS.length);
  });
});
