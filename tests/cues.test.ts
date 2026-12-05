import { describe, expect, it } from 'vitest';
import {
  crowdFor,
  engineTone,
  hapticFor,
  packLevel,
  PACK_RANGE,
  radioFor,
  spotterCall,
  windLevel,
} from '../src/audio/cues';

describe('audio and haptic cues', () => {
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
    expect(radioFor({ type: 'finished', position: 1, out: false })).toBe(
      'You won it! Checkered flag!',
    );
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

  it('varies the spotter lines but keeps the key calls', () => {
    const loose = new Set([0, 1, 2, 3].map((n) => radioFor({ type: 'loose' }, n)));
    expect(loose.size).toBe(2);
    expect(radioFor({ type: 'green' }, 3)).toBe('Green, green, green');
    expect(radioFor({ type: 'green', restart: true }, 0)).not.toBeNull();
    expect(radioFor({ type: 'lap', lap: 9, lapsToGo: 5 })).toBe('Five to go');
    expect(radioFor({ type: 'damage', level: 25 })).toBeNull();
    expect(radioFor({ type: 'damage', level: 50 })).not.toBeNull();
    expect(radioFor({ type: 'finished', position: 4, out: false })).toBe('P4. Good run');
    expect(radioFor({ type: 'finished', position: 12, out: false })).toBe('P12');
    expect(radioFor({ type: 'launch', result: 'early' })).toBeNull();
  });

  it('has the crowd roar at the green and the win, not for every bump', () => {
    expect(crowdFor({ type: 'green' })).toBeGreaterThan(0.5);
    expect(crowdFor({ type: 'finished', position: 1, out: false })).toBe(1);
    expect(crowdFor({ type: 'contact', otherId: 2, kind: 'side' })).toBeNull();
    expect(crowdFor({ type: 'lap', lap: 3, lapsToGo: 10 })).toBeNull();
  });

  it('hears the pack louder when it is closer and bigger', () => {
    expect(packLevel([])).toBe(0);
    expect(packLevel([PACK_RANGE + 1, -PACK_RANGE - 5])).toBe(0);
    expect(packLevel([5])).toBeGreaterThan(packLevel([40]));
    expect(packLevel([5, -5, 10])).toBeGreaterThan(packLevel([5]));
    expect(packLevel(Array.from({ length: 30 }, () => 1))).toBe(1);
  });

  it('raises wind noise with speed', () => {
    expect(windLevel(0)).toBe(0);
    expect(windLevel(1)).toBeGreaterThan(windLevel(0.5));
  });
});
