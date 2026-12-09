/** Shared by the crew server and the game: names and codes made safe. */

/** A name made safe to show: letters, spaces, hyphens, dots and apostrophes. */
export function cleanText(s: unknown, max: number): string {
  if (typeof s !== 'string') return '';
  return s
    .replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function normalCode(s: unknown): string {
  return typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}
