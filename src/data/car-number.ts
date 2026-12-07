/**
 * The player's car number. The sponsor paints the car; the number is the one
 * thing the player picks. The car's identity in the sim and the career stays
 * `PLAYER.number`; this is what the screen shows (see `carNumber` in roster.ts).
 */

export const DEFAULT_NUMBER = '88';

/** A saved car number, or the default. Old saves kept it in the paint scheme. */
export function readCarNumber(raw: unknown, oldPaint?: unknown): string {
  if (typeof raw === 'string' && /^\d{1,2}$/.test(raw)) return raw;
  if (oldPaint && typeof oldPaint === 'object') {
    const n = (oldPaint as Record<string, unknown>).number;
    if (typeof n === 'string' && /^\d{1,2}$/.test(n)) return n;
  }
  return DEFAULT_NUMBER;
}

/** The next car number up or down, 0 to 99, skipping numbers other cars run. */
export function stepNumber(num: string, dir: 1 | -1, taken: ReadonlySet<string>): string {
  let n = Number(num);
  for (let i = 0; i < 100; i++) {
    n = (n + dir + 100) % 100;
    if (!taken.has(String(n))) return String(n);
  }
  return num;
}
