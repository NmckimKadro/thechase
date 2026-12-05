/**
 * The phone side of the game: haptics, keeping the screen on during a race,
 * and pausing when the app goes to the background. In the Capacitor apps these
 * use the native plugins; in the browser and the installed web app they fall
 * back to what the browser offers (vibration, the Wake Lock API, page
 * visibility). Every call is best effort: a phone that can't do one of these
 * still plays.
 */
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { KeepAwake } from '@capacitor-community/keep-awake';

const native = Capacitor.isNativePlatform();

/** A native tap's weight for a vibration length: light, medium or heavy. */
export function impactFor(ms: number): 'light' | 'medium' | 'heavy' {
  return ms <= 30 ? 'light' : ms <= 70 ? 'medium' : 'heavy';
}

const STYLE = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy };

/**
 * Plays a vibration pattern (ms on, ms off, ms on...). Native apps play each
 * "on" as a tap of matching weight, which feels crisper than a buzz and works
 * on iPhones; browsers use navigator.vibrate (Android only).
 */
export function haptic(pattern: number | readonly number[]): void {
  const parts = typeof pattern === 'number' ? [pattern] : pattern;
  if (!native) {
    try {
      navigator.vibrate?.([...parts]);
    } catch {
      // No vibration here (iPhone Safari).
    }
    return;
  }
  let at = 0;
  parts.forEach((ms, i) => {
    if (i % 2 === 0) {
      const style = STYLE[impactFor(ms)];
      setTimeout(() => void Haptics.impact({ style }).catch(() => undefined), at);
    }
    at += ms;
  });
}

let awake = false;

/** Keeps the screen on while racing (no touches during a race, so phones would dim). */
export function keepAwake(on: boolean): void {
  if (on === awake) return;
  awake = on;
  void (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(() => undefined);
}

/** Calls `pause` when the app goes to the background (home button, a call, the app switcher). */
export function onBackground(pause: () => void): void {
  if (!native) return; // The browser's visibilitychange covers the web app.
  void App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) pause();
  }).catch(() => undefined);
  void App.addListener('pause', pause).catch(() => undefined);
}
