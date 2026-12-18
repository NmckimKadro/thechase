/**
 * What the sound and haptics do for each moment, as plain data, so it can be
 * tested without a browser. `audio.ts` turns these into sound.
 */

/** A moment in the race the sound answers: contact, light (a rub) or hard (a hit). */
export type SoundEvent = { type: 'contact'; kind: 'rub' | 'bump' };

/** The crowd's level between swells. */
export const CROWD_BED = 0.06;

/** Wind and road noise rise with speed (a fraction of base speed). */
export function windLevel(speed: number): number {
  const s = Math.max(0, Math.min(1.2, speed));
  return 0.05 * s * s;
}

/** Short tones for the menus: frequency (Hz), length (s) and level. */
export const UI_TONES = {
  tap: { freq: 1250, seconds: 0.035, level: 0.05 },
  back: { freq: 700, seconds: 0.05, level: 0.05 },
} as const;
export type UiTone = keyof typeof UI_TONES;

/** Vibration in ms for a moment, or null: a short tap for a rub, longer for a hit. */
export function hapticFor(e: SoundEvent): number | number[] | null {
  return e.kind === 'rub' ? 30 : 50;
}

/**
 * Engine tone from speed (as a fraction of base speed) and whether Gas is held:
 * pitch follows speed, and the gas opens the filter and the volume up.
 */
export function engineTone(
  speed: number,
  gas: boolean,
): { freq: number; cutoff: number; gain: number } {
  const s = Math.max(0, Math.min(1.2, speed));
  return {
    freq: 38 + 62 * s,
    cutoff: (gas ? 900 : 420) + 900 * s,
    gain: (gas ? 0.11 : 0.06) * (0.35 + 0.65 * Math.min(1, s)),
  };
}
