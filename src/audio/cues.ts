/**
 * What the placeholder audio and haptics do for each moment, as plain data, so
 * it can be tested without a browser. `audio.ts` turns these into sound.
 */
import type { RaceEvent } from '../sim';

export type SpotState = 'clear' | 'car' | 'wall';

/** The spotter's call when a side changes: "Car high", then "Clear" once it's gone. */
export function spotterCall(dir: -1 | 1, before: SpotState, now: SpotState): string | null {
  if (before === now) return null;
  if (now === 'car') return dir < 0 ? 'Car low' : 'Car high';
  if (before === 'car' && now === 'clear') return 'Clear';
  return null;
}

/** Spotter radio for race events (countdown and green get tones instead). */
export function radioFor(e: RaceEvent): string | null {
  switch (e.type) {
    case 'green':
      return 'Green, green, green';
    case 'caution':
      return 'Caution, caution. Slow it down';
    case 'one-to-go':
      return 'One to go. Line it up';
    case 'lap':
      return e.lapsToGo === 1 ? 'White flag' : e.lapsToGo <= 3 ? `${e.lapsToGo} to go` : null;
    case 'loose':
      return 'Easy, easy';
    case 'finished':
      return e.out ? null : e.position === 1 ? 'You won it!' : `P${e.position}`;
    default:
      return null;
  }
}

/** Vibration in ms for an event, or null. Short taps for small things, longer for hits. */
export function hapticFor(e: RaceEvent): number | number[] | null {
  switch (e.type) {
    case 'green':
      return 40;
    case 'caution':
      return [30, 60, 30];
    case 'launch':
      return e.result === 'perfect' ? [20, 40, 20] : null;
    case 'contact':
      return e.kind === 'side' ? 50 : 90;
    case 'spin':
      return null;
    case 'loose':
      return 25;
    case 'wall':
      return 110;
    case 'blocked':
      return e.reason === 'car' ? 15 : null;
    case 'finished':
      return e.out ? 200 : e.position === 1 ? [60, 60, 60, 60, 120] : 60;
    default:
      return null;
  }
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
