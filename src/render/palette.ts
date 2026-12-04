import type { Scenery } from '../sim';
import { color } from '../ui/tokens';

/**
 * Colors the renderer draws with. Scenery colors are art and live here; anything
 * that is also UI (the player's red, flag yellow) comes from the design tokens.
 */
export const SCENE = {
  skyTop: '#141c36',
  skyMid: '#3b3d70',
  skyHorizon: '#f08a5d',
  haze: '240,138,93',
  standsBase: '#262838',
  stands: '#30334a',
  standsLights: 'rgba(255,255,255,.14)',
  pole: '#1b1d29',
  lamp: '#fff6d8',
  lampGlow: 'rgba(255,246,216,.08)',
  grass: '#2c6834',
  grassAlt: '#2f6e37',
  apron: '#8d9399',
  apronAlt: '#9aa0a6',
  asphalt: '#3a3d43',
  asphaltAlt: '#3e4147',
  apronLine: '#f2c230',
  wallLine: '#e9e9e4',
  laneLine: 'rgba(255,255,255,.35)',
  wall: '#d9d9d2',
  wallAlt: '#f2f2ee',
  fence: 'rgba(190,200,215,.16)',
  fencePost: 'rgba(30,32,40,.7)',
  checkerDark: '#111',
  checkerLight: '#fff',
  /** The restart zone line across the track before the start/finish line. */
  zoneLine: color.flag,
  shadow: 'rgba(0,0,0,.4)',
  tire: '#141618',
  taillight: '#ff3b30',
  diffuser: '#202327',
  /** Car art: the outline ink, window glass and the glare across it. */
  carInk: '#121317',
  carGlass: '#2e3d5c',
  carGlare: 'rgba(255,255,255,.12)',
  roofNumber: '#fff',
  spotterArrow: '232,51,42',
  /** Color-blind setting: flag yellow (color.flag) instead of red. */
  spotterArrowSafe: '255,210,63',
  mapBack: 'rgba(10,12,14,.6)',
  mapTrack: 'rgba(220,224,230,.75)',
  mapPlayer: color.flag,
  mapField: 'rgba(163,167,173,.55)',
  mapLeader: '#f1f0ea',
  mapOutline: '#141619',
} as const;

export const PLAYER_COLOR = color.red;

/** The prototype's nine AI colors, then evenly spread hues for bigger fields. */
const AI_COLORS = [
  '#1f6feb',
  '#f2c230',
  '#2bb673',
  '#7a3cff',
  '#ff8a00',
  '#e9e9e4',
  '#00a6c8',
  '#c07a2c',
  '#ff4fa3',
];

export function aiColor(index: number): string {
  const known = AI_COLORS[index];
  if (known) return known;
  // Golden-angle hue steps keep neighbors in the grid apart.
  const hue = Math.round((index * 137.508) % 360);
  const light = 48 + ((index * 7) % 3) * 8;
  return hslToHex(hue, 70, light);
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

const shadeCache = new Map<string, string>();

/** Darken (f < 1) or lighten (f > 1) a #rrggbb color. Cached: the renderer asks every frame. */
export function shade(hex: string, f: number): string {
  const key = hex + f;
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const out = shadeUncached(hex, f);
  shadeCache.set(key, out);
  return out;
}

function shadeUncached(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const m = (v: number) =>
    Math.round(Math.max(0, Math.min(255, f < 1 ? v * f : v + (255 - v) * (f - 1))));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

/** Sky by track scenery: dusk (the prototype's), a night race under the lights, and a day race. */
export const SKY: Record<Scenery, { top: string; mid: string; horizon: string; haze: string }> = {
  dusk: { top: SCENE.skyTop, mid: SCENE.skyMid, horizon: SCENE.skyHorizon, haze: SCENE.haze },
  night: { top: '#05070f', mid: '#0f1430', horizon: '#2a3157', haze: '90,110,170' },
  day: { top: '#3f7fc4', mid: '#79acdc', horizon: '#cfe3f0', haze: '210,225,240' },
};
