import { describe, expect, it } from 'vitest';
import {
  TRACKS,
  BLUE_RIDGE,
  CROSSROADS,
  SAND_COAST,
  SUNFLOWER,
  THE_HANDLE,
  TRI_PEAKS,
} from '../src/data/tracks';
import { distanceToCorner, inCorner, turnSpeed } from '../src/sim';
import { pathPos, pieces, scaleTo } from '../src/sim/shape';

describe('track shapes', () => {
  it('every shape closes and keeps the lap length', () => {
    for (const t of TRACKS) {
      if (!t.shape) continue;
      const path = pieces(scaleTo(t.shape, t.length));
      expect(path.length).toBeCloseTo(t.length, 6);
      const [x0, y0] = pathPos(path, 0);
      const [x1, y1] = pathPos(path, path.length - 1e-6);
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1e-3);
    }
  });

  it('finds the turns: two on ovals and tri-ovals, three on the triangle, four on the rectangle', () => {
    expect(SAND_COAST.turns).toHaveLength(2);
    expect(BLUE_RIDGE.turns).toHaveLength(2);
    expect(TRI_PEAKS.turns).toHaveLength(3);
    expect(CROSSROADS.turns).toHaveLength(4);
    expect(SUNFLOWER.turns).toBeUndefined();
  });

  it('gives a wider turn more speed, up to the cap', () => {
    const speeds = (THE_HANDLE.turns ?? []).map((t) => t.speed);
    expect(Math.min(...speeds)).toBe(1);
    expect(Math.max(...speeds)).toBeGreaterThan(1);
    for (const t of TRI_PEAKS.turns ?? []) expect(t.speed).toBeLessThanOrEqual(1.06);
  });

  it('the start line is on the frontstretch, before turn 1', () => {
    for (const t of TRACKS) {
      expect(inCorner(t, t.startLine)).toBe(false);
      expect(distanceToCorner(t, t.startLine)).toBeGreaterThan(0);
      expect(turnSpeed(t, t.startLine)).toBe(1);
    }
  });
});
