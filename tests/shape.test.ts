import { describe, expect, it } from 'vitest';
import {
  TRACKS,
  BLUE_RIDGE,
  CROSSROADS,
  SAND_COAST,
  SUNFLOWER,
  TRI_PEAKS,
} from '../src/data/tracks';
import { pathPos, pieces, scaleTo } from '../src/sim/shape';
import { turnsOf, type Track } from '../src/sim/track';

const LAP = 1000;
const turns = (t: Track) => (t.shape ? turnsOf(pieces(scaleTo(t.shape, LAP))) : []);

describe('track shapes', () => {
  it('every shape closes and keeps the lap length', () => {
    for (const t of TRACKS) {
      if (!t.shape) continue;
      const path = pieces(scaleTo(t.shape, LAP));
      expect(path.length).toBeCloseTo(LAP, 6);
      const [x0, y0] = pathPos(path, 0);
      const [x1, y1] = pathPos(path, path.length - 1e-6);
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1e-3);
    }
  });

  it('finds the turns: two on ovals and tri-ovals, three on the triangle, four on the rectangle', () => {
    expect(turns(SAND_COAST)).toHaveLength(2);
    expect(turns(BLUE_RIDGE)).toHaveLength(2);
    expect(turns(TRI_PEAKS)).toHaveLength(3);
    expect(turns(CROSSROADS)).toHaveLength(4);
    expect(SUNFLOWER.shape).toBeUndefined();
  });

  it('turns run in order along the lap', () => {
    for (const t of TRACKS) {
      const ts = turns(t);
      for (let i = 0; i < ts.length; i++) {
        const u = ts[i];
        if (!u) continue;
        expect(u.s1).toBeGreaterThan(u.s0);
        if (i > 0) expect(u.s0).toBeGreaterThanOrEqual(ts[i - 1]?.s1 ?? 0);
      }
    }
  });
});
