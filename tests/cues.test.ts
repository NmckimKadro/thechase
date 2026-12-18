import { describe, expect, it } from 'vitest';
import { engineTone, hapticFor, windLevel } from '../src/audio/cues';

describe('audio and haptic cues', () => {
  it('vibrates harder for a hit than a rub', () => {
    const rub = hapticFor({ type: 'contact', kind: 'rub' });
    const hit = hapticFor({ type: 'contact', kind: 'bump' });
    expect(typeof rub === 'number' && typeof hit === 'number' && hit > rub).toBe(true);
  });

  it('raises the engine pitch with speed and opens it up on the gas', () => {
    expect(engineTone(1, true).freq).toBeGreaterThan(engineTone(0.5, true).freq);
    expect(engineTone(1, true).gain).toBeGreaterThan(engineTone(1, false).gain);
    expect(engineTone(5, true).freq).toBe(engineTone(1.2, true).freq);
  });

  it('raises wind noise with speed', () => {
    expect(windLevel(0)).toBe(0);
    expect(windLevel(1)).toBeGreaterThan(windLevel(0.5));
  });
});
