import { describe, expect, it } from 'vitest';
import { addFrame, BUDGET, budgetScale, createBudget, SCALES } from '../src/game/frame-budget';

/** Frames `ms` apart for `seconds`, each doing `work` ms of work (all of it by default). */
const run = (b: ReturnType<typeof createBudget>, ms: number, seconds: number, work = ms) => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (addFrame(b, ms, work)) changes++;
  return changes;
};

describe('frame budget', () => {
  it('stays sharp at 60 fps and on 120 Hz screens', () => {
    const b = createBudget();
    run(b, 1000 / 60, 60);
    run(b, 1000 / 120, 60);
    expect(budgetScale(b)).toBe(SCALES[0]);
  });

  it('steps down when frames run long, one level at a time', () => {
    const b = createBudget();
    run(b, 33, BUDGET.slowFor + 1);
    expect(budgetScale(b)).toBe(SCALES[1]);
    run(b, 33, 30);
    expect(budgetScale(b)).toBe(SCALES[SCALES.length - 1]);
  });

  it('steps back up after a long stretch with room to spare, waiting longer each time', () => {
    const b = createBudget();
    run(b, 33, BUDGET.slowFor + 1);
    expect(b.level).toBe(1);
    // 60 fps with little work: room to spare, but it waits twice as long now.
    run(b, 1000 / 60, BUDGET.fastFor * 2 - 2, 3);
    expect(b.level).toBe(1);
    run(b, 1000 / 60, 4, 3);
    expect(b.level).toBe(0);
  });

  it("doesn't step up while a 60 fps frame is using most of its time", () => {
    const b = createBudget();
    run(b, 33, BUDGET.slowFor + 1);
    run(b, 1000 / 60, 120, 12);
    expect(b.level).toBe(1);
  });

  it('ignores one-off hitches and tab switches', () => {
    const b = createBudget();
    for (let i = 0; i < 600; i++) addFrame(b, i % 120 === 0 ? 2000 : 1000 / 60, 5);
    for (let i = 0; i < 600; i++) addFrame(b, i % 60 === 0 ? 80 : 1000 / 60, 5);
    expect(b.level).toBe(0);
  });
});
