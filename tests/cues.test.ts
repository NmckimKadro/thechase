import { describe, expect, it } from 'vitest';
import { engineTone, hapticFor, radioFor, spotterCall } from '../src/audio/cues';

describe('placeholder audio and haptic cues', () => {
  it('calls a car alongside, then clear', () => {
    expect(spotterCall(1, 'clear', 'car')).toBe('Car high');
    expect(spotterCall(-1, 'clear', 'car')).toBe('Car low');
    expect(spotterCall(1, 'car', 'clear')).toBe('Clear');
    expect(spotterCall(1, 'car', 'car')).toBeNull();
    expect(spotterCall(-1, 'clear', 'wall')).toBeNull();
    expect(spotterCall(-1, 'wall', 'clear')).toBeNull();
  });

  it('only talks on the radio for the moments that matter', () => {
    expect(radioFor({ type: 'lap', lap: 5, lapsToGo: 1 })).toBe('White flag');
    expect(radioFor({ type: 'lap', lap: 3, lapsToGo: 3 })).toBe('3 to go');
    expect(radioFor({ type: 'lap', lap: 2, lapsToGo: 20 })).toBeNull();
    expect(radioFor({ type: 'finished', position: 1, out: false })).toBe('You won it!');
    expect(radioFor({ type: 'countdown', n: 2 })).toBeNull();
  });

  it('vibrates harder for bigger hits', () => {
    const side = hapticFor({ type: 'contact', otherId: 1, kind: 'side' });
    const dump = hapticFor({ type: 'contact', otherId: 1, kind: 'dump' });
    expect(typeof side === 'number' && typeof dump === 'number' && dump > side).toBe(true);
    expect(hapticFor({ type: 'lap', lap: 2, lapsToGo: 3 })).toBeNull();
  });

  it('raises the engine pitch with speed and opens it up on the gas', () => {
    expect(engineTone(1, true).freq).toBeGreaterThan(engineTone(0.5, true).freq);
    expect(engineTone(1, true).gain).toBeGreaterThan(engineTone(1, false).gain);
    expect(engineTone(5, true).freq).toBe(engineTone(1.2, true).freq);
  });
});
