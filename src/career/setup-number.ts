/**
 * The setup number (Nolan, Dec 14; Legend careers only): every track has a
 * hidden number in each series, fixed for the whole career. The driver guesses
 * it before a race on Next race's Setup page; the closer the guess, the better
 * the car (`tune`, 0 to 1, which the chase race turns into grip and top speed:
 * `CHASE.tune`). The crew chief's stars, a chief whose specialty is the track's
 * kind, the team's shops and the driver's rating for the track's kind narrow
 * the range the crew calls out. Hit the number once and it's known there for
 * good. AI teams get closer the better the team. Pure: no DOM, seeded only.
 */
import type { TrackKind } from '../sim';

export const SETUP_NUMBER = {
  /** The top of each series' number (the bottom is 0). */
  range: { regional: 100, truck: 200, national: 250, premier: 500 } as Record<string, number>,
  /** The crew's range as a share of the series' numbers: a half-star chief, a 5-star chief. */
  widthWorst: 0.3,
  widthBest: 0.06,
  /** × the range when the chief's specialty is the track's kind. */
  specialty: 0.15,
  /** × the range from the team's shops (level 1 to 10) and the driver's rating there (40 to 100). */
  teamSpread: 0.2,
  driverSpread: 0.2,
  /** The narrowest range called out, in numbers. */
  minWidth: 2,
  /** A guess this share of the series' numbers away is the worst setup (tune 0). */
  reach: 0.3,
  /**
   * How the setup falls off with the miss (Nolan, Dec 14): above 1 it's flat by
   * the number (1 or 2 off is all but the same car) and steeper further out.
   */
  curve: 2,
} as const;

/** What narrows the range: the chief, the team, the driver. */
export interface SetupCrew {
  /** Crew chief stars, 0.5 to 5. */
  chiefStars: number;
  /** The chief's specialty is this track's kind. */
  specialist: boolean;
  /** The team's shops, 1 to 10. */
  team: number;
  /** The driver's rating for the track's kind, 0 to 100. */
  driver: number;
}

/** Where a number is kept: one per series and track. */
export function setupKey(seriesId: string, trackId: string): string {
  return `${seriesId}/${trackId}`;
}

/** The top of a series' numbers. */
export function setupRange(seriesId: string): number {
  return SETUP_NUMBER.range[seriesId] ?? 100;
}

function hash(seed: number, text: string): number {
  let h = (seed ^ 0x5bd1e995) >>> 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}
/** A share 0 to 1 from the seed and a label. */
function unit(seed: number, text: string): number {
  return hash(seed, text) / 4294967296;
}

/** The track's hidden number in a series, the same all career. */
export function setupTarget(careerSeed: number, seriesId: string, trackId: string): number {
  return Math.floor(
    unit(careerSeed, `n:${setupKey(seriesId, trackId)}`) * (setupRange(seriesId) + 1),
  );
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** How wide the crew's range is, in numbers. */
export function hintWidth(crew: SetupCrew, range: number): number {
  const S = SETUP_NUMBER;
  const q = clamp((crew.chiefStars - 0.5) / 4.5, 0, 1);
  // From the worst chief to the best, evenly by ratio.
  let share = S.widthWorst * Math.pow(S.widthBest / S.widthWorst, q);
  if (crew.specialist) share *= S.specialty;
  share *= 1 + S.teamSpread * (1 - 2 * clamp((crew.team - 1) / 9, 0, 1));
  share *= 1 + S.driverSpread * (1 - 2 * clamp((crew.driver - 40) / 60, 0, 1));
  return Math.max(S.minWidth, Math.round(share * range));
}

/** The range the crew calls out: it always holds the number, which sits anywhere in it. */
export function setupHint(
  careerSeed: number,
  seriesId: string,
  trackId: string,
  crew: SetupCrew,
): { lo: number; hi: number } {
  const range = setupRange(seriesId);
  const target = setupTarget(careerSeed, seriesId, trackId);
  const w = Math.min(range, hintWidth(crew, range));
  const lo = clamp(
    target - Math.round(unit(careerSeed, `h:${setupKey(seriesId, trackId)}`) * w),
    0,
    range - w,
  );
  return { lo, hi: lo + w };
}

/** How good the car is from a guess: 1 on the number, 0 a long way off. */
export function tuneScore(guess: number, target: number, range: number): number {
  const miss = Math.min(1, Math.abs(guess - target) / (SETUP_NUMBER.reach * range));
  return clamp(1 - Math.pow(miss, SETUP_NUMBER.curve), 0, 1);
}

/** How close a guess was, in words for the screens. */
export function closeness(guess: number, target: number, range: number): string {
  const e = Math.abs(guess - target) / range;
  if (e === 0) return 'Spot on';
  // The crew says which way, so a miss teaches you something (Dec 16, the playtest critic).
  const way = guess < target ? 'go higher' : 'go lower';
  if (e <= 0.01) return `Very close, ${way}`;
  if (e <= 0.04) return `Close, ${way}`;
  if (e <= 0.1) return `A way off, ${way}`;
  return `Way off, ${way}`;
}

/** What the career remembers about a track's number: the last guess and whether it was hit. */
export interface SetupNote {
  guess: number;
  /** The closest any guess there has come, in numbers. */
  best: number;
  /** The number was hit: it shows from now on. */
  known: boolean;
}

/** The note after a race run with `guess`. */
export function noteAfter(note: SetupNote | undefined, guess: number, target: number): SetupNote {
  const off = Math.abs(guess - target);
  return {
    guess,
    best: Math.min(off, note?.best ?? Infinity),
    known: (note?.known ?? false) || off === 0,
  };
}

/**
 * An AI team's setup, 0 to 1: its crew's range from the team's shops and the
 * driver's stars, and a guess anywhere in it (`u1`, `u2`: seeded draws).
 */
export function aiTune(team: number, stars: number, range: number, u1: number, u2: number): number {
  // A team's chief is about as good as the team; the driver's stars stand in for the rating.
  const crew: SetupCrew = {
    chiefStars: clamp(team / 2, 0.5, 5),
    specialist: false,
    team,
    driver: 40 + (clamp(stars, 0.5, 5) - 0.5) * (60 / 4.5),
  };
  const w = hintWidth(crew, range);
  return tuneScore(Math.round(u1 * w), Math.round(u2 * w), range);
}

/** The track kind a chief's specialty has to match. */
export function specialistFor(specialty: string, kind: TrackKind): boolean {
  return specialty === kind;
}
