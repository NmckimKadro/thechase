import { describe, expect, it, vi } from 'vitest';
import { haptic, impactFor, keepAwake } from '../src/platform/device';

describe('device', () => {
  it('maps vibration lengths to tap weights', () => {
    expect(impactFor(15)).toBe('light');
    expect(impactFor(50)).toBe('medium');
    expect(impactFor(110)).toBe('heavy');
  });

  it('vibrates through the browser outside the native apps', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    haptic([60, 60, 120]);
    haptic(40);
    expect(vibrate).toHaveBeenCalledWith([60, 60, 120]);
    expect(vibrate).toHaveBeenCalledWith([40]);
    vi.unstubAllGlobals();
  });

  it('keeping the screen on never throws where it is not supported', () => {
    expect(() => {
      keepAwake(true);
      keepAwake(false);
    }).not.toThrow();
  });
});
