/**
 * The Chase's visual system: one set of colors, type and spacing for every
 * screen. CSS reads these as custom properties (`applyTokens` sets them on the
 * root); canvas code imports them directly. Add a token here before using a
 * new value anywhere else.
 */

export const color = {
  // Surfaces
  bg: '#141619',
  surface: '#1d2024',
  surfaceSunk: '#121417',
  /** Panels over the race view: dark, slightly see-through. */
  glass: 'rgba(16, 18, 21, 0.78)',
  scrim: 'rgba(12, 14, 16, 0.78)',
  line: '#2e3238',
  lineStrong: '#4a4f57',
  // Text
  ink: '#f1f0ea',
  inkMuted: '#a3a7ad',
  inkOnAccent: '#141619',
  // Brand and meaning
  /** Flag yellow: the player's position, highlights, focus. */
  flag: '#ffd23f',
  flagDeep: '#3a3115',
  /** Gas and the main action. Deep enough for ink text on it to pass WCAG AA (4.5:1). */
  red: '#cf2a22',
  redDeep: '#3a1917',
  clear: '#5fd47a',
  caution: '#f2c230',
  danger: '#ff5a4f',
  draft: '#7fd3ff',
  /** Chase Cash: the green coin, its darker rim and the CC stamped on it. */
  cash: '#3fbf5f',
  cashDeep: '#1f7a3a',
  cashInk: '#0f3d1d',
  track: '#0c0e10',
} as const;

export const font = {
  /** Pixel display face for numbers, headings and buttons: a racing-jersey look,
   *  sharp at every size, and a 5 that can't be read as an S. Single weight. */
  display: "'Jersey 10', ui-monospace, monospace",
  body: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
} as const;

/** Type scale in px. */
export const text = {
  xs: 11,
  sm: 13,
  md: 16,
  lg: 20,
  xl: 26,
  xxl: 36,
  hero: 56,
} as const;

/** The Larger text setting: the small sizes step up; the display sizes are big enough. */
export const textLarge = {
  xs: 13,
  sm: 15,
  md: 17,
} as const;

/** Spacing scale in px (4 px grid). */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 24,
  6: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
} as const;

/** Smallest touch target, in px. */
export const touchMin = 44;

export const motion = {
  fast: '120ms',
  base: '180ms',
} as const;

/** All tokens as CSS custom properties, e.g. --color-flag, --text-lg, --space-3. */
export function cssVariables(): Record<string, string> {
  const vars: Record<string, string> = {};
  const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
  for (const [k, v] of Object.entries(color)) vars[`--color-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(font)) vars[`--font-${k}`] = v;
  for (const [k, v] of Object.entries(text)) vars[`--text-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(textLarge)) vars[`--text-large-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(space)) vars[`--space-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(radius)) vars[`--radius-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(motion)) vars[`--motion-${k}`] = v;
  vars['--touch-min'] = `${touchMin}px`;
  return vars;
}

export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(cssVariables())) root.style.setProperty(k, v);
}
