/**
 * Who the player is: the name, face and first team picked on the New career
 * screen, Retro Bowl style. Pure: the face is a set of numbers that
 * `src/render/face.ts` draws, and Random driver draws from fixed name pools
 * with a seed.
 */
import { STARTER_TEAMS, type StarterTeam } from '../data/tour';

export interface DriverName {
  first: string;
  last: string;
}

/** How many faces the picker steps through. */
export const FACE_COUNT = 48;

/** A face as numbers: indexes into the skin and hair colors in palette.ts. */
export interface FaceLook {
  /** 0 to 5. */
  skin: number;
  /** 0 buzz, 1 side part, 2 curls, 3 long, 4 bald, 5 flat top. */
  hair: number;
  /** 0 to 5. */
  hairColor: number;
  /** 0 none, 1 mustache, 2 beard. */
  beard: number;
  /** 0 straight, 1 raised, 2 set (determined). */
  brow: number;
  /** 0 smile, 1 big grin, 2 smirk. */
  mouth: number;
}

export const SKIN_TONES = 6;
export const HAIR_STYLES = 6;
export const HAIR_COLORS = 6;

/** Face number n, spread so the faces next to each other look different. */
export function faceLook(n: number): FaceLook {
  const i = ((Math.round(n) % FACE_COUNT) + FACE_COUNT) % FACE_COUNT;
  const skin = i % SKIN_TONES;
  const hair = Math.floor(i / SKIN_TONES) % HAIR_STYLES;
  const hairColor = (i * 5 + Math.floor(i / 12)) % HAIR_COLORS;
  const b = (i * 7) % 8;
  return {
    skin,
    hair,
    hairColor,
    beard: b === 1 ? 1 : b === 4 ? 2 : 0,
    brow: (i * 5 + 1) % 3,
    mouth: Math.floor(i / 2) % 3,
  };
}

/** The face before and after n, wrapping round. */
export function stepFace(n: number, dir: 1 | -1): number {
  return (((n + dir) % FACE_COUNT) + FACE_COUNT) % FACE_COUNT;
}

/** Longest first or last name the screens have room for. */
export const NAME_MAX = 14;

/** A typed name made safe to show: letters, spaces, hyphens, dots and apostrophes. */
export function cleanName(s: string): string {
  return s
    .replace(/[^\p{L}\p{M} .'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trimStart()
    .slice(0, NAME_MAX);
}

/** Both parts filled in once trimmed. */
export function nameReady(n: DriverName): boolean {
  return cleanName(n.first).trim().length > 0 && cleanName(n.last).trim().length > 0;
}

/** "J. Mercer" for tables, or "You" when there's no name (older saves). */
export function shortName(n: DriverName | undefined): string {
  if (!n || !n.last.trim()) return 'You';
  const f = n.first.trim();
  return f ? `${f[0]}. ${n.last.trim()}` : n.last.trim();
}

/** "Joe Mercer", or "You". */
export function fullName(n: DriverName | undefined): string {
  if (!n) return 'You';
  const s = `${n.first.trim()} ${n.last.trim()}`.trim();
  return s || 'You';
}

/** Name pools for Random driver. Made up; none is a real driver's name. */
const FIRST = [
  'Joe',
  'Remy',
  'Tessa',
  'Jules',
  'Nora',
  'Beau',
  'Ruby',
  'Dell',
  'Lena',
  'Mack',
  'Sadie',
  'Cody',
  'Wren',
  'Eli',
  'Hattie',
  'Rocco',
  'Maya',
  'Dean',
  'Callie',
  'Tucker',
];
const LAST = [
  'Mercer',
  'Pruitt',
  'Varner',
  'Ashcroft',
  'Bramlett',
  'Okafor',
  'Delgado',
  'Whitlock',
  'Sorensen',
  'Nakamura',
  'Fairbanks',
  'Ledbetter',
  'Calloway',
  'Ridley',
  'Haskins',
  'Castillo',
  'Pellham',
  'Draper',
  'Lindqvist',
  'Abernathy',
];

export interface Identity {
  name: DriverName;
  face: number;
  teamId: string;
}

/** A random name, face and team from a seed (the New career screen's Random driver button). */
export function randomIdentity(seed: number): Identity {
  let x = seed >>> 0 || 1;
  const next = (n: number) => {
    // xorshift32: small and seeded, so the same seed gives the same driver.
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x % n;
  };
  const first = FIRST[next(FIRST.length)] ?? 'Joe';
  const last = LAST[next(LAST.length)] ?? 'Mercer';
  const team = STARTER_TEAMS[next(STARTER_TEAMS.length)] ?? STARTER_TEAMS[0];
  return { name: { first, last }, face: next(FACE_COUNT), teamId: team?.id ?? '' };
}

export function starterTeam(id: string): StarterTeam {
  return STARTER_TEAMS.find((t) => t.id === id) ?? (STARTER_TEAMS[0] as StarterTeam);
}

/** The news story after you sign, like Retro Bowl's hiring news. */
export function signingNews(o: {
  name: DriverName;
  age: number;
  teamName: string;
  seriesName: string;
  number: string;
  /** The car's sponsor, or empty when one is still to be signed. */
  sponsor: string;
  opener: string;
}): string[] {
  const last = o.name.last.trim() || 'The rookie';
  return [
    `${o.teamName} has signed ${o.age}-year-old rookie ${fullName(o.name)} to drive the #${o.number} ${o.sponsor ? `${o.sponsor} ` : ''}car in the ${o.seriesName}.${o.sponsor ? '' : ' Next up: finding a sponsor to put on it.'}`,
    `${last} makes a first start at the ${o.opener}. The team is small and the budget is tight, but a few good finishes would get the bigger teams calling.`,
  ];
}
