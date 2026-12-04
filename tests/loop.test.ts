import { describe, expect, it } from 'vitest';
import { advance, createFixedStep } from '../src/game/loop';

const DT = 1 / 60;

function ticksFor(frames: number[]): number {
  const loop = createFixedStep();
  return frames.reduce((n, f) => n + advance(loop, f, DT).steps, 0);
}

describe('fixed-timestep loop', () => {
  it('runs one tick per frame at 60 Hz', () => {
    expect(ticksFor(Array.from({ length: 600 }, () => 1 / 60))).toBe(600);
  });

  it('runs the same number of ticks per second at 120 Hz, 90 Hz and 30 Hz', () => {
    for (const hz of [120, 90, 30]) {
      const ticks = ticksFor(Array.from({ length: hz * 10 }, () => 1 / hz));
      expect(Math.abs(ticks - 600)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps time across uneven frames', () => {
    const frames = Array.from({ length: 1000 }, (_, i) => (i % 3 === 0 ? 0.025 : 0.0125));
    const total = frames.reduce((a, b) => a + b, 0);
    expect(Math.abs(ticksFor(frames) - total * 60)).toBeLessThanOrEqual(1);
  });

  it('caps a long hitch instead of fast-forwarding the race', () => {
    const loop = createFixedStep();
    const r = advance(loop, 2, DT);
    expect(r.steps).toBe(5);
    expect(r.dropped).toBe(true);
    expect(loop.carry).toBeLessThan(DT);
  });

  it('reports how far between ticks to draw', () => {
    const loop = createFixedStep();
    const r = advance(loop, DT * 1.5, DT);
    expect(r.steps).toBe(1);
    expect(r.alpha).toBeCloseTo(0.5, 6);
  });
});
