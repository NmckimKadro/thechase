/**
 * Lap times on the race HUD (Nolan's pick, 2026-12-08): a small Last / Best box
 * top right under the minimap, and a banner for a few seconds each time you
 * cross the line with a timed lap. The first lap and laps under caution aren't
 * timed. Pure, so it can be tested.
 */
import type { RaceState } from '../sim';

/** best: the last lap set a new best. slower: it missed the best. none: no lap yet. */
export type LapState = 'none' | 'best' | 'slower';

/** Seconds as a lap time: 21.84, or 1:04.20 past a minute. Dashes for none. */
export function lapClock(seconds: number): string {
  if (!(seconds > 0)) return '--.--';
  // Rounded once, to hundredths, so 59.999 reads 1:00.00 and not 60.00.
  const cs = Math.round(seconds * 100);
  const min = Math.floor(cs / 6000);
  const rest = ((cs % 6000) / 100).toFixed(2);
  return min > 0 ? `${min}:${rest.padStart(5, '0')}` : rest;
}

export interface LapBox {
  last: string;
  best: string;
  state: LapState;
}

type LapStats = Pick<RaceState['stats'], 'lastLap' | 'lastLapNo' | 'bestLap'>;

function stateOf(st: LapStats): LapState {
  if (!(st.lastLap > 0)) return 'none';
  // bestLap already counts the last lap, so a new best is the same number.
  return st.lastLap <= st.bestLap ? 'best' : 'slower';
}

export function lapBox(st: LapStats): LapBox {
  return { last: lapClock(st.lastLap), best: lapClock(st.bestLap), state: stateOf(st) };
}

export interface LapBanner {
  /** "Lap 6" */
  title: string;
  time: string;
  /** "New best", or how far off the best: "+0.55". */
  note: string;
  state: LapState;
}

/** The banner for the lap just timed, or null before one. */
export function lapBanner(st: LapStats): LapBanner | null {
  const state = stateOf(st);
  if (state === 'none') return null;
  const off = Math.max(0.01, Math.round((st.lastLap - st.bestLap) * 100) / 100);
  return {
    title: `Lap ${st.lastLapNo}`,
    time: lapClock(st.lastLap),
    note: state === 'best' ? 'New best' : `+${off.toFixed(2)}`,
    state,
  };
}

/** How long the banner stays up, in seconds. */
export const LAP_BANNER_SECONDS = 3;
