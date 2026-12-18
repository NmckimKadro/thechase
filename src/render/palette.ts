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

/** Driver portraits (face.ts): skin tones and hair colors, by the numbers in `faceLook`. */
export const FACE = {
  skin: ['#f3d2b3', '#e8b98f', '#c98e62', '#a86b45', '#7a4a2e', '#5a3521'],
  hair: ['#1c1a19', '#4a2f1d', '#7a5230', '#d9b26a', '#a8442a', '#9a9a96'],
  /** A shade under each skin tone, same order: the shadow side of the face. */
  skinShade: ['#ddb393', '#cf9c72', '#ae744b', '#8e5634', '#623a22', '#472918'],
  /** Gray for older crew chiefs. */
  gray: '#c4c3bd',
  mouth: '#5a2a24',
  teeth: '#ffffff',
  eye: '#ffffff',
  blush: 'rgba(232, 96, 84, 0.28)',
  headset: '#2a2b30',
  /** Crew chiefs for hire wear a plain gray crew shirt; yours wears the sponsor's. */
  crew: { primary: '#c9c7bf', secondary: '#4a4a52' },
} as const;

/** The player's car when no paint is set: the default paint's red. */
export const PLAYER_COLOR = '#e8332a';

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

/** Badge colors for the car makes (data/makes.ts): ink, gold, blue, white, red, navy. */
export const MAKE_INK: Record<string, string> = {
  k: '#141414',
  g: '#ffd23f',
  b: '#2f6fe0',
  w: '#ffffff',
  r: '#cf2a22',
  n: '#14204a',
};

/** The chase-view race's 3D world (src/chase/screen.ts): flat colors, black outlines. */
export const CHASE3D = {
  sky: '#8fc7ee',
  haze: '#b4d9f0',
  grass: '#4c9a4a',
  grassLight: '#57a653',
  berm: '#3f8744',
  asphalt: '#3b3e46',
  groove: '#2f3138',
  seam: '#33363d',
  apron: '#4d515b',
  line: '#f1f0ea',
  inner: '#ffd23f',
  wall: '#ecebe4',
  wallTop: '#d9d7ce',
  wallBlocks: ['#cf2a22', '#2659d9', '#ffd23f', '#14204a'],
  fence: 'rgba(40,44,52,0.9)',
  fenceWire: 'rgba(230,235,240,0.22)',
  stand: '#8b929e',
  crowd: ['#cf2a22', '#ffe14a', '#f1f0ea', '#2659d9', '#f26a1b', '#5fd47a', '#14204a'],
  pit: '#5b606a',
  haulers: ['#cf2a22', '#2659d9', '#f2c230', '#f1f0ea', '#1f9d55', '#f26a1b'],
  pylon: '#14204a',
  tree: '#2f6f38',
  cloud: '#ffffff',
  ink: '#141414',
  glass: '#1b2530',
  /** The sky's streaks on the cars' glass. */
  glint: '#4a6175',
  tire: '#1a1a1a',
  tail: '#ff3b30',
  /** Tail lights while a car brakes. */
  brakeLight: '#ff6a4d',
  /** The car bodies (src/chase/car-model.ts): bumpers, lamps, the pickup's bed, wheels, the number roundel. */
  chrome: '#c9cdd4',
  lamp: '#fff1b8',
  bed: '#2a2d33',
  rim: '#5a5f68',
  /** The dark wheel well behind each tire, and the tire's sidewall marks. */
  well: '#0b0b0c',
  sidewall: '#e9e6da',
  lug: '#ffd23f',
  roundel: '#f6f5ef',
  smoke: '#ecece8',
  spark: '#ffd23f',
  mapTrack: '#6b717c',
  barBack: '#23262b',
  gas: 'rgba(63,191,95,',
  brake: 'rgba(207,42,34,',
  pad: 'rgba(16,18,21,0.5)',
  padLine: 'rgba(255,255,255,0.8)',
} as const;

/**
 * The 3D race's venues (src/chase/venue.ts): the sky and light by time of day,
 * the racing surface, and the art for each track's skyline and landmarks.
 */
export const VENUE3D = {
  day: { sky: '#8fc7ee', haze: '#b4d9f0', light: 1 },
  dusk: { sky: '#e9a36b', haze: '#d8a483', light: 0.8 },
  night: { sky: '#0d1430', haze: '#1c2547', light: 0.55 },
  /** Asphalt, the rubbered groove and the apron by surface. */
  asphalt: { road: '#3b3e46', groove: '#2f3138', apron: '#4d515b' },
  concrete: { road: '#9c9d98', groove: '#7d7e7a', apron: '#b3b4ae' },
  dirt: { road: '#8a5a33', groove: '#6f4526', apron: '#9b6a3f' },
  /** Grass by region: lush, southern pine country, desert scrub. */
  grass: {
    lush: ['#4c9a4a', '#57a653'],
    pine: ['#4a8d45', '#53984d'],
    desert: ['#b9a06a', '#c4ab74'],
  },
  pine: '#24583a',
  leaf: '#2f7a3a',
  trunk: '#6b4a2e',
  palm: '#2f8a4a',
  city: ['#3a4256', '#4a5470', '#2c3346', '#56607c'],
  window: '#ffd98a',
  neon: ['#ff4fa3', '#39e6ff', '#ffd23f', '#9b6bff'],
  mesa: '#b0573a',
  mesaTop: '#c97a52',
  mountain: '#5d7290',
  ridge: '#476a5a',
  snow: '#e8eef5',
  hill: '#3f7a48',
  water: '#2f6f9a',
  sand: '#e3cf9a',
  field: '#e9c13b',
  bricks: '#9a3b2a',
  pagoda: ['#e6e1d3', '#2a2d33'],
  /** The Circuit of the Americas' observation tower: the white shaft and deck, the red veil. */
  tower: ['#eceae4', '#d23a2e'],
  screen: '#10131a',
  screenGlow: '#39a0ff',
  pole: '#8d939c',
  lamp: '#fffbe8',
} as const;
