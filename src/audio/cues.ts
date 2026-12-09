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

/**
 * Spotter radio for race events (countdown and green get tones too). Most
 * moments have a few ways to say them; `n` picks one, so the same call doesn't
 * sound canned every time.
 */
export function radioFor(e: RaceEvent, n = 0): string | null {
  const pick = (lines: readonly string[]) => lines[Math.abs(n) % lines.length] ?? null;
  switch (e.type) {
    case 'green':
      return e.restart
        ? pick(['Green flag, go go go', 'Restart, green, green'])
        : 'Green, green, green';
    case 'caution':
      return pick(['Caution, caution. Slow it down', "Yellow's out. Slow it down"]);
    case 'launch':
      return e.result === 'perfect' ? pick(['Great launch!', 'Nailed the start']) : null;
    case 'lap':
      return e.lapsToGo === 1
        ? 'White flag'
        : e.lapsToGo === 5
          ? 'Five to go'
          : e.lapsToGo <= 3
            ? `${e.lapsToGo} to go`
            : null;
    case 'loose':
      return pick(['Easy, easy', 'Lift, lift']);
    case 'slid-up':
      return pick(['You slid up a lane', 'Up the track. Gather it up']);
    case 'wall':
      return pick(['Wall! Check up', 'In the fence. Brake earlier']);
    case 'damage':
      return e.level >= 50 ? pick(['That hurt the car', 'Car is hurt. Take it easy']) : null;
    case 'moved-over':
      return pick(["Lane's open, go", 'They let you by']);
    case 'finished':
      if (e.out) return null;
      if (e.position === 1) return 'You won it! Checkered flag!';
      return e.position <= 5 ? `P${e.position}. Good run` : `P${e.position}`;
    default:
      return null;
  }
}

/**
 * How loud the crowd swells for an event, 0 to 1, or null for no change. The
 * crowd sits quietly under the engines and roars for the moments people stand for.
 */
export function crowdFor(e: RaceEvent): number | null {
  switch (e.type) {
    case 'green':
      return 0.9;
    case 'caution':
      return 0.5;
    case 'contact':
      return e.kind === 'side' || e.kind === 'rub' || e.kind === 'bump' ? null : 0.45;
    case 'wall':
      return 0.55;
    case 'lap':
      return e.lapsToGo === 1 ? 0.6 : null;
    case 'finished':
      return e.out ? null : e.position === 1 ? 1 : 0.6;
    default:
      return null;
  }
}

/** The crowd's level between swells. */
export const CROWD_BED = 0.06;

/** Distance (track units) inside which other engines are heard. */
export const PACK_RANGE = 60;

/**
 * How loud the pack around you is, 0 to 1, from the distances to other cars
 * (any sign). Close cars count most; a handful right around you is full.
 */
export function packLevel(distances: readonly number[]): number {
  let sum = 0;
  for (const d of distances) {
    const a = Math.abs(d);
    if (a < PACK_RANGE) sum += (1 - a / PACK_RANGE) ** 2;
  }
  return Math.min(1, sum / 2.5);
}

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
      return e.kind === 'rub' ? 30 : e.kind === 'side' || e.kind === 'bump' ? 50 : 90;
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
