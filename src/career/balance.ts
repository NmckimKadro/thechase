/**
 * Tight or loose (Nolan, Dec 18; Legend careers): the car's setup is a balance
 * knob, -8 (tighter) to +8 (looser). Every track has an ideal setting per
 * series, fixed for the career, and the weekend's weather moves it a little:
 * a hot, slick track makes the car looser, so the ideal goes tighter. The
 * crew suggests a setting and a range they trust; it's never sure, even with
 * the best chief, team and a 100 rating. In the race a miss is felt (tight
 * pushes up in the middle of the turns, loose steps out off them), the crew
 * radios how it feels, and each caution allows a small adjustment. Your rating
 * and the chief only make that read sharper. Pure: no DOM, seeded only.
 */
export const BALANCE = {
  /** The knob runs -max (tighter) to +max (looser), in rounds. */
  max: 8,
  /** A track's ideal before the weather: -base to +base. */
  base: 5,
  /** The weekend's weather moves the ideal up to this many rounds. */
  weather: 2,
  /** The crew's guess is off by up to this many rounds: the worst crew, the best. */
  errWorst: 3,
  errBest: 1,
  /** A chief this good allows for the weather in the suggestion. */
  weatherStars: 3,
  /** Rounds you can change under one caution. */
  adjust: 2,
  /** The radio's read: rating there for a fair read, for an exact one; a chief this good adds a step. */
  readFair: 60,
  readSharp: 85,
  readChief: 4,
  /** How the crew's quality is made, 0 to 1 in all: the chief's stars, specialty, team shops, your rating. */
  weights: { chief: 0.5, specialty: 0.2, team: 0.15, driver: 0.15 },
} as const;

/** What the crew has to go on: the chief, the team, the driver. */
export interface BalanceCrew {
  /** Crew chief stars, 0.5 to 5. */
  chiefStars: number;
  /** The chief's specialty is this track's kind. */
  specialist: boolean;
  /** The team's shops, 1 to 10. */
  team: number;
  /** The driver's rating for the track's kind, 0 to 100. */
  driver: number;
}

/** Where a track's notes are kept: one per series and track. */
export function balanceKey(seriesId: string, trackId: string): string {
  return `${seriesId}/${trackId}`;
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
/** A whole number -n to n from the seed and a label, each as likely. */
function spread(seed: number, text: string, n: number): number {
  return Math.min(n, Math.floor(unit(seed, text) * (2 * n + 1)) - n);
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** The track's ideal in a series before the weather, the same all career. */
export function balanceBase(careerSeed: number, seriesId: string, trackId: string): number {
  return spread(careerSeed, `b:${balanceKey(seriesId, trackId)}`, BALANCE.base);
}

/**
 * The weekend's weather, -2 (hot and slick: the car runs looser) to 2 (cool
 * and grippy: it runs tighter), from the race's seed.
 */
export function weatherFor(raceSeed: number): number {
  return spread(raceSeed, 'weather', BALANCE.weather);
}

/** The weather in words, and what it does to the car. */
export function weatherWords(w: number): { sky: string; effect: string } {
  if (w <= -2) return { sky: 'Hot and slick', effect: 'the car will run a lot looser' };
  if (w === -1) return { sky: 'Warm', effect: 'the car will run a little looser' };
  if (w === 0) return { sky: 'Mild', effect: 'no change from the weather' };
  if (w === 1) return { sky: 'Cool', effect: 'the car will run a little tighter' };
  return { sky: 'Cold and grippy', effect: 'the car will run a lot tighter' };
}

/**
 * The ideal setting this weekend. A hot track loosens the car, so the ideal
 * goes tighter (lower): it's the base plus the weather.
 */
export function idealFor(base: number, weather: number): number {
  return clamp(base + weather, -BALANCE.max, BALANCE.max);
}

/** How good the crew is at this, 0 to 1. */
export function crewQuality(crew: BalanceCrew): number {
  const W = BALANCE.weights;
  return clamp(
    W.chief * clamp((crew.chiefStars - 0.5) / 4.5, 0, 1) +
      (crew.specialist ? W.specialty : 0) +
      W.team * clamp((crew.team - 1) / 9, 0, 1) +
      W.driver * clamp((crew.driver - 40) / 60, 0, 1),
    0,
    1,
  );
}

/** How many rounds the crew's guess can be off: 3 for the worst crew, 1 for the best (never 0). */
export function crewError(crew: BalanceCrew): number {
  const q = crewQuality(crew);
  return Math.round(BALANCE.errWorst - (BALANCE.errWorst - BALANCE.errBest) * q);
}

/**
 * The crew's suggestion for the race and the range they trust round it. A
 * chief under `weatherStars` doesn't allow for the weather, so on a hot or
 * cold weekend the ideal can sit outside their range.
 */
export function crewCall(
  raceSeed: number,
  key: string,
  base: number,
  weather: number,
  crew: BalanceCrew,
): { at: number; lo: number; hi: number; weather: boolean } {
  const err = crewError(crew);
  const allows = crew.chiefStars >= BALANCE.weatherStars;
  const truth = allows ? idealFor(base, weather) : base;
  const at = clamp(truth + spread(raceSeed, `c:${key}`, err), -BALANCE.max, BALANCE.max);
  return {
    at,
    lo: clamp(at - err, -BALANCE.max, BALANCE.max),
    hi: clamp(at + err, -BALANCE.max, BALANCE.max),
    weather: allows,
  };
}

/**
 * How sharp the radio's read of the car is: 0 says only tight or loose, 1 how
 * much in words, 2 the rounds. Your rating for the track's kind sets it, and a
 * good chief adds a step.
 */
export function readLevel(driver: number, chiefStars: number): 0 | 1 | 2 {
  const B = BALANCE;
  const base = driver >= B.readSharp ? 2 : driver >= B.readFair ? 1 : 0;
  return Math.min(2, base + (chiefStars >= B.readChief ? 1 : 0)) as 0 | 1 | 2;
}

/**
 * An AI team's miss in rounds (signed): better teams start closer, and none
 * is spot on every week. `u1` is a seeded draw, 0 to 1.
 */
export function aiBalance(team: number, stars: number, u1: number): number {
  const crew: BalanceCrew = {
    chiefStars: clamp(team / 2, 0.5, 5),
    specialist: false,
    team,
    driver: 40 + (clamp(stars, 0.5, 5) - 0.5) * (60 / 4.5),
  };
  const e = crewError(crew);
  return Math.min(e, Math.floor(clamp(u1, 0, 0.999999) * (2 * e + 1)) - e);
}

/** What the career keeps of the last race at a track. */
export interface BalanceNote {
  /** The setting at the green and at the flag. */
  start: number;
  end: number;
  /** How the car felt at the flag: setting minus ideal (+ loose, - tight). */
  feel: number;
  weather: number;
}

/** The note after a race: started at `start`, adjusted by `adjusted`, against `ideal`. */
export function noteAfter(
  start: number,
  adjusted: number,
  ideal: number,
  weather: number,
): BalanceNote {
  const end = clamp(start + adjusted, -BALANCE.max, BALANCE.max);
  return { start, end, feel: end - ideal, weather };
}

/** The setting as the screens show it: +2, 0, -3. */
export function settingText(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

/** How the car feels, exactly, for the results and the notebook. */
export function feelWords(feel: number): string {
  if (feel === 0) return 'dialed in';
  const n = Math.abs(feel);
  const rounds = n === 1 ? 'a round' : `${n} rounds`;
  return feel > 0 ? `${rounds} loose` : `${rounds} tight`;
}

/** The crew's radio call on how the car feels, as sharp as the read allows. */
export function radioCall(feel: number, read: 0 | 1 | 2): string {
  if (feel === 0) return read === 0 ? 'Car feels good.' : 'Car is dialed in. Leave it.';
  const loose = feel > 0;
  const n = Math.abs(feel);
  const where = loose ? 'off the turns' : 'in the middle';
  const word = loose ? 'loose' : 'tight';
  if (read === 0) return `Car feels ${word}.`;
  if (read === 1) {
    const how = n === 1 ? 'a little ' : n >= 4 ? 'really ' : '';
    return `Car's ${how}${word} ${where}.`;
  }
  return `${n === 1 ? 'A round' : `${n} rounds`} ${word} ${where}.`;
}

/** The fix for a feel: which way to go. */
export function fixWords(feel: number): string {
  return feel > 0 ? 'Tighten it' : feel < 0 ? 'Loosen it' : 'Leave it';
}

/** The read in words, for the Setup page. */
export const READ_WORDS: readonly string[] = ['Rough', 'Fair', 'Sharp'];
