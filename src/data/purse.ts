/**
 * Prize money for a finish (placeholder until the career sets each series'
 * purse in Phase 3). The winner's share scales with the field, the rest falls
 * off toward the back, and every lap led pays a bonus.
 */

/** What the winner takes home in a 20-car field. */
export const WINNER_PURSE = 40_000;
/** The last-place car still gets this share of the winner's purse. */
export const LAST_SHARE = 0.12;
/** Paid for every lap led. */
export const LAP_LED_BONUS = 250;

export interface Earnings {
  finish: number;
  lapsLed: number;
  total: number;
}

/** `scale` multiplies the whole purse (the career's fan zone, see `purseScale`). */
export function earningsFor(
  position: number,
  fieldSize: number,
  lapsLed: number,
  scale = 1,
): Earnings {
  const field = Math.max(1, fieldSize);
  const winner = WINNER_PURSE * (field / 20);
  // 1 for the winner down to 0 for last, curved so the top spots pay most.
  const t = field === 1 ? 1 : 1 - (Math.min(position, field) - 1) / (field - 1);
  const share = LAST_SHARE + (1 - LAST_SHARE) * t * t;
  const finish = Math.round((winner * share * scale) / 100) * 100;
  const led = Math.round(lapsLed * LAP_LED_BONUS * scale);
  return { finish, lapsLed: led, total: finish + led };
}

/** Whole dollars with thousands separators, e.g. "$40,000". */
export function money(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US');
}
