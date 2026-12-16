import { describe, expect, it } from 'vitest';
import { createLessons, LESSON, lessonTip, updateLessons } from '../src/ui/chase-lessons';

const feed = { green: true, speed: 0, gas: 0, brake: 0, steer: 0, draft: 0 };
const run = (l: ReturnType<typeof createLessons>, f: Partial<typeof feed>, secs: number) => {
  for (let t = 0; t < secs * 60; t++) updateLessons(l, { ...feed, ...f }, 1 / 60);
};

describe('chase lessons', () => {
  it('waits for each action in turn', () => {
    const l = createLessons();
    run(l, { gas: 0 }, 10);
    expect(l.step).toBe('gas');
    expect(lessonTip(l, true)?.title).toBe('Hold Gas');
    run(l, { gas: 1, speed: 30 }, 1.1);
    expect(l.step).toBe('steer');
    run(l, { gas: 1, speed: 30 }, 5);
    expect(l.step).toBe('steer');
    run(l, { steer: 0.6 }, 1.3);
    expect(l.step).toBe('brake');
    run(l, { brake: 0.8 }, 0.4);
    expect(l.step).toBe('draft');
    run(l, { draft: 0.6 }, 1.1);
    expect(l.step).toBe('go');
    expect(lessonTip(l, true)?.count).toBe('');
    run(l, {}, LESSON.goShow + 0.1);
    expect(lessonTip(l, true)).toBeNull();
  });

  it('does not count anything before the green', () => {
    const l = createLessons();
    run(l, { green: false, gas: 1, speed: 30 }, 3);
    expect(l.step).toBe('gas');
    expect(lessonTip(l, false)?.title).toBe('Wait for the green');
  });

  it('lets the draft lesson pass when there is nobody to draft', () => {
    const l = createLessons();
    l.step = 'draft';
    run(l, {}, LESSON.draftGive + 0.1);
    expect(l.step).toBe('go');
  });
});
