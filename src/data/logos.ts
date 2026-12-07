/**
 * Sponsor logos: one flat pictogram per sponsor, picked from words in its
 * name (Honey gets a honeycomb, Chili a flame). Each icon is an SVG path in a
 * 24 by 24 box, filled with the even-odd rule, so the same shape draws in the
 * DOM (an <svg>) and on canvas (a Path2D) on the car. Every sponsor is made up
 * and so is every icon.
 */
import type { Sponsor } from './roster';

/** A circle as path data: centre and radius. */
const dot = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

export const ICONS = {
  drop: 'M12 2C12 2 5 10.5 5 15a7 7 0 0 0 14 0C19 10.5 12 2 12 2Z',
  mountain: 'M1.5 20 9 6.5l4 6.8L16 9l6.5 11Z',
  tree: `M11 15h2v7h-2Z${dot(12, 9, 6.5)}${dot(7.5, 13, 3.5)}${dot(16.5, 13, 3.5)}`,
  horseshoe: 'M4 3h4.5v8.5a3.5 3.5 0 0 0 7 0V3H20v8.5a8 8 0 0 1-16 0Z',
  paw: `${dot(5.5, 10, 2.3)}${dot(9.5, 5.5, 2.3)}${dot(14.5, 5.5, 2.3)}${dot(18.5, 10, 2.3)}M12 11.5c3.5 0 6.5 4.5 6.5 7a2.5 2.5 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-2.5c0-2.5 3-7 6.5-7Z`,
  honeycomb: 'M12 1.5 21 6.7v10.6L12 22.5 3 17.3V6.7ZM12 7.2 7.9 9.6v4.8L12 16.8l4.1-2.4V9.6Z',
  truck: `M1.5 5.5h13v11h-13ZM15.5 9h4l3 4v3.5h-7Z${dot(6, 18, 2.4)}${dot(18, 18, 2.4)}`,
  star: 'M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.2L12 17.6l-6.4 3.6L7 14l-5.3-5 7.2-.9Z',
  flame:
    'M12 1.5c1.2 4.5 7 6.5 7 13a7 7 0 0 1-14 0c0-3.4 1.8-5.6 3.3-6.8-.1 2.3.8 3.8 2.2 4.3-.4-3.7.3-7.2 1.5-10.5Z',
  loaf: 'M2.5 12.5C2.5 7.5 7 5 12 5s9.5 2.5 9.5 7.5V19a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19ZM7 9.5l-1.6 3 1.3.7 1.6-3ZM11.4 9l-1.6 3 1.3.7 1.6-3ZM15.8 9.5l-1.6 3 1.3.7 1.6-3Z',
  cup: 'M3.5 8h14v6.5a5.5 5.5 0 0 1-5.5 5.5H9a5.5 5.5 0 0 1-5.5-5.5ZM17.5 9.5h1.5a3.5 3.5 0 0 1 0 7h-2v-2.2h2a1.3 1.3 0 0 0 0-2.6h-1.5ZM7 2.5h2v4H7ZM11 2.5h2v4h-2Z',
  moon: 'M14.5 2.5a9.5 9.5 0 1 0 7 15.8A8 8 0 0 1 14.5 2.5Z',
  bolt: 'M13.5 1.5 4 14h7l-1.5 8.5L20 10h-7Z',
  shield: 'M12 1.5 20.5 5v6.5c0 5.2-3.6 9.4-8.5 11-4.9-1.6-8.5-5.8-8.5-11V5Z',
  wave: 'M1.5 9c3.5-3 7-3 10.5 0s7 3 10.5 0v4.5c-3.5 3-7 3-10.5 0s-7-3-10.5 0ZM1.5 16.5c3.5-3 7-3 10.5 0s7 3 10.5 0V21H1.5Z',
  wheel: `${dot(12, 12, 10.5)}${dot(12, 12, 6)}${dot(12, 12, 2.2)}`,
  gear: 'M10 1.5h4l.6 3 2.2 1 2.6-1.7 2.8 2.8-1.7 2.6 1 2.2 3 .6v4l-3 .6-1 2.2 1.7 2.6-2.8 2.8-2.6-1.7-2.2 1-.6 3h-4l-.6-3-2.2-1-2.6 1.7-2.8-2.8 1.7-2.6-1-2.2-3-.6v-4l3-.6 1-2.2-1.7-2.6 2.8-2.8 2.6 1.7 2.2-1ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  leaf: 'M20.5 2.5C9 2.5 3.5 8 3.5 15.5c0 1.6.3 3 .8 4.3L2.5 21.5 4 23l2-2c1.3.6 2.8.9 4.5.9 7.5 0 10-8.5 10-19.4ZM8 18.5l7.5-9 1.2 1-7.5 9Z',
  house: 'M12 2 1.5 11h3v10.5h5.5V15h4v6.5h5.5V11h3Z',
  wrench:
    'M15.5 1.5a6.5 6.5 0 0 0-6 9L1.8 18.2a2 2 0 0 0 0 2.8l1.2 1.2a2 2 0 0 0 2.8 0l7.7-7.7a6.5 6.5 0 0 0 9-6l-3.8 3.7-3.7-1-1-3.7Z',
  boot: 'M5 1.5h8v11l6.5 3a3 3 0 0 1 1.5 2.6v3.4H3V19c0-2 2-2.5 2-4.5Z',
  pizza:
    'M12 22.5 1.5 4.5c6.5-4 14.5-4 21 0Z' +
    dot(10, 8, 1.6) +
    dot(14.5, 9.5, 1.6) +
    dot(12, 14, 1.6),
  sun: `${dot(12, 12, 5)}M11 1h2v4h-2ZM11 19h2v4h-2ZM1 11h4v2H1ZM19 11h4v2h-4ZM4.2 2.8l2.8 2.8-1.4 1.4-2.8-2.8ZM18.4 17l2.8 2.8-1.4 1.4-2.8-2.8ZM2.8 19.8 5.6 17 7 18.4l-2.8 2.8ZM17 5.6l2.8-2.8 1.4 1.4-2.8 2.8Z`,
  anvil: 'M2 5.5h15.5c0 3 2.5 4.5 4.5 4.5v2.5H16.5v2.5l3 3v3h-15v-3l3-3v-2.5c-3 0-5.5-3-5.5-7Z',
  can: 'M6 3.5h12l-.8 2H6.8ZM6.5 6.5h11v13.5a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20Z',
} as const;

export type LogoIcon = keyof typeof ICONS;

/** Words in a sponsor's name and the icon they call for, checked in order. */
const WORDS: readonly [RegExp, LogoIcon][] = [
  [/honey|comb|yellowjacket/i, 'honeycomb'],
  [/chili|grill|barbecue|smoke|cinder|propane|ember|salsa|firefly|welding/i, 'flame'],
  [/bakery|bread|biscuit/i, 'loaf'],
  [/coffee|diner|dairy/i, 'cup'],
  [/night|moon/i, 'moon'],
  [/pool|water|glass/i, 'drop'],
  [/summit|ridge|mesa|canyon|peak|quarry/i, 'mountain'],
  [/oak|pine|wood|timber|lumber|sawmill|juniper|redbud|magnolia|dogwood|tree/i, 'tree'],
  [/horseshoe|lucky|wagon/i, 'horseshoe'],
  [/pet|wildcat|fox|rabbit|catfish/i, 'paw'],
  [/truck|freight|trailer|towing|flatbed|boxcar|haul/i, 'truck'],
  [/star|drive-in/i, 'star'],
  [/insurance|bank|credit|ironclad/i, 'shield'],
  [/marine|river|lake|bay|tide|harbor|paddle/i, 'wave'],
  [/tire|wheel/i, 'wheel'],
  [/parts|brake|equipment|mill/i, 'gear'],
  [/seed|farm|feed|clover|thistle|topsoil|sage|meadow|leaf/i, 'leaf'],
  [/roof|builders|plumbing|furniture|porch|mattress/i, 'house'],
  [/tool|hardware/i, 'wrench'],
  [/boot/i, 'boot'],
  [/pizza/i, 'pizza'],
  [/sun|sky|lantern|bright/i, 'sun'],
  [/anvil/i, 'anvil'],
  [/cola|drink|oil|lubricant|jerky|snack|batter/i, 'can'],
  [/spark|wire|wireless|bolt|electric/i, 'bolt'],
];

/** Icons for names no word matches, picked from the name so a sponsor keeps its icon. */
const FALLBACK: readonly LogoIcon[] = ['star', 'shield', 'bolt', 'sun', 'leaf', 'wheel'];

/** The sponsor's icon: its own when set, or one picked from its name. */
export function logoIcon(sponsor: Pick<Sponsor, 'name'> & { logo?: LogoIcon }): LogoIcon {
  if (sponsor.logo) return sponsor.logo;
  for (const [re, icon] of WORDS) if (re.test(sponsor.name)) return icon;
  let h = 0;
  for (const ch of sponsor.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length] ?? 'star';
}
