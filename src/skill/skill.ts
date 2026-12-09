/**
 * The player's Skill rating (Nolan, 2026-12-08): the same six areas as the
 * career ratings plus an overall, 0 to 100, but measuring driving only. It
 * lives outside any career, counts every race (career and quick), survives a
 * career restart and feeds the crew boards.
 *
 * Each race gives a score per area it says something about; the area keeps a
 * running average (the first few races count fully, then each race is a fifth
 * of it). The difficulty caps a race's score (Rookie 75, Pro 90, Legend 100),
 * and a race on a difficulty capped below an area's rating leaves it alone, so
 * easier races never pull you down.
 *
 * Pace is the yardstick: your best lap against the field's best green lap in
 * the same race (`race.stats.fieldBest`), with your car's speed from shops and
 * crew taken back out, so a better car doesn't buy Skill.
 */
import type { RaceState } from '../sim';
import { playerCar, position } from '../sim';
import { RATING_KEYS, type RatingKey } from '../career/driver';

export type SkillArea = RatingKey;

export interface AreaRating {
  /** 0 to 100, with a fraction. */
  rating: number;
  /** Races that scored this area. */
  races: number;
}

/** One personal best lap: per track and series. */
export interface PersonalLap {
  time: number;
  /** Date the lap was set, YYYY-MM-DD. */
  date: string;
  where: 'career' | 'quick';
  difficulty: 'pro' | 'legend';
}

export interface SkillProfile {
  areas: Partial<Record<SkillArea, AreaRating>>;
  /** Races counted. */
  races: number;
  /** Best laps by `lapKey(series, track)`; Pro and Legend races only. */
  laps: Record<string, PersonalLap>;
}

export const SKILL = {
  /** The highest a race on each difficulty can score. */
  cap: { rookie: 75, pro: 90, legend: 100 },
  /** Pace: score at the field's best lap, and points per 1% faster (or slower). */
  paceAtField: 75,
  pacePerPercent: 10,
  /** Track-type score: this share pace, the rest the finish. */
  paceShare: 0.7,
  /** Racecraft: base, points per pass a minute (superspeedway passes count less), per contact, per wreck. */
  racecraftBase: 60,
  perPassMinute: 8,
  perPassMinuteSuper: 1,
  passMax: 30,
  perContact: 12,
  perWreck: 20,
  /** Drafting: base plus share of the race in the draft. Not on short tracks. */
  draftBase: 40,
  draftPerShare: 100,
  /** Restarts: base plus points per spot gained per restart. */
  restartBase: 60,
  perRestartSpot: 10,
  /** A race's weight once an area has this many races (until then, a plain average). */
  settled: 5,
} as const;

const clamp = (n: number) => Math.max(1, Math.min(100, n));

export function newSkill(): SkillProfile {
  return { areas: {}, races: 0, laps: {} };
}

export function lapKey(seriesId: string, trackId: string): string {
  return `${seriesId}:${trackId}`;
}

/** A race's score per area, before the difficulty cap. Areas the race can't judge are left out. */
export function raceScores(race: RaceState): Partial<Record<SkillArea, number>> {
  const P = playerCar(race);
  const st = race.stats;
  const field = race.cars.length;
  const pos = race.player.out ? field : position(race, P);
  const minutes = Math.max(1, race.clock / 60);
  const kind = race.track.kind;
  const scores: Partial<Record<SkillArea, number>> = {};
  const fieldBest = st.fieldBest ?? 0;
  if (st.bestLap > 0 && fieldBest > 0) {
    const speed = race.config.car?.speed ?? 1;
    const ratio = (st.bestLap * speed) / fieldBest;
    const pace = SKILL.paceAtField - (ratio - 1) * 100 * SKILL.pacePerPercent;
    const finish = field > 1 ? 100 * (1 - (pos - 1) / (field - 1)) : 100;
    scores[kind] = clamp(SKILL.paceShare * clamp(pace) + (1 - SKILL.paceShare) * finish);
  }
  const perMinute = kind === 'superspeedway' ? SKILL.perPassMinuteSuper : SKILL.perPassMinute;
  scores.racecraft = clamp(
    SKILL.racecraftBase +
      Math.min(SKILL.passMax, (st.passes / minutes) * perMinute) -
      st.contacts * SKILL.perContact -
      st.wrecked.length * SKILL.perWreck,
  );
  if (kind !== 'short' && race.clock > 0) {
    scores.drafting = clamp(SKILL.draftBase + (st.draftSeconds / race.clock) * SKILL.draftPerShare);
  }
  if (st.cautions > 0) {
    scores.restarts = clamp(
      SKILL.restartBase + (st.restartGains / st.cautions) * SKILL.perRestartSpot,
    );
  }
  return scores;
}

export interface SkillChange {
  profile: SkillProfile;
  /** Areas whose shown number moved, and by how much. */
  moves: Partial<Record<SkillArea, number>>;
  /** The overall before and after (0 before any race). */
  overallBefore: number;
  overallAfter: number;
  /** Set when this race's best lap is a new personal best for the track and series. */
  newBest: { time: number; old: number } | null;
}

/** Fold a finished race into the profile. Returns a new profile. */
export function addRace(
  profile: SkillProfile,
  race: RaceState,
  where: 'career' | 'quick',
  seriesId: string,
  date: string,
): SkillChange {
  const difficulty = race.config.difficulty;
  const cap = SKILL.cap[difficulty];
  const areas = { ...profile.areas };
  const moves: Partial<Record<SkillArea, number>> = {};
  for (const [k, raw] of Object.entries(raceScores(race)) as [SkillArea, number][]) {
    const now = areas[k];
    const score = Math.min(cap, raw);
    if (!now) {
      areas[k] = { rating: score, races: 1 };
      moves[k] = Math.floor(score);
      continue;
    }
    // An easier race never pulls a rating down, nor lifts it past the cap.
    if (cap < now.rating) continue;
    const w = 1 / Math.min(now.races + 1, SKILL.settled);
    const rating = Math.min(Math.max(now.rating, cap), now.rating + w * (score - now.rating));
    areas[k] = { rating, races: now.races + 1 };
    const d = Math.floor(rating) - Math.floor(now.rating);
    if (d !== 0) moves[k] = d;
  }
  const laps = { ...profile.laps };
  let newBest: SkillChange['newBest'] = null;
  const best = race.stats.bestLap;
  if (best > 0 && difficulty !== 'rookie') {
    const key = lapKey(seriesId, race.track.id);
    const old = laps[key];
    if (!old || best < old.time) {
      laps[key] = { time: best, date, where, difficulty };
      newBest = { time: best, old: old?.time ?? 0 };
    }
  }
  const next: SkillProfile = { areas, races: profile.races + 1, laps };
  return {
    profile: next,
    moves,
    overallBefore: skillOverall(profile),
    overallAfter: skillOverall(next),
    newBest,
  };
}

/** The overall Skill: the average of the rated areas, shown as a whole number; 0 before any race. */
export function skillOverall(profile: SkillProfile): number {
  const rated = RATING_KEYS.map((k) => profile.areas[k]).filter((a): a is AreaRating => !!a);
  if (rated.length === 0) return 0;
  return Math.floor(rated.reduce((a, r) => a + r.rating, 0) / rated.length);
}

/** The area you're best at, for a board row ("Short tracks 92"), or null before any race. */
export function bestArea(profile: SkillProfile): { key: SkillArea; rating: number } | null {
  let best: { key: SkillArea; rating: number } | null = null;
  for (const k of RATING_KEYS) {
    const a = profile.areas[k];
    if (a && (!best || a.rating > best.rating)) best = { key: k, rating: Math.floor(a.rating) };
  }
  return best;
}

/** A shown rating per area, or null where no race has scored it yet. */
export function skillRows(profile: SkillProfile): { key: SkillArea; rating: number | null }[] {
  return RATING_KEYS.map((key) => {
    const a = profile.areas[key];
    return { key, rating: a ? Math.floor(a.rating) : null };
  });
}
