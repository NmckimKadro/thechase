/**
 * The Skill profile's save: `thechase.skill.v1`, apart from the career so a
 * career restart keeps it. Checked field by field on load.
 */
import { RATING_KEYS } from '../career/driver';
import { newSkill, type PersonalLap, type SkillProfile } from '../skill/skill';
import type { KeyValueStore } from './settings';

export const SKILL_KEY = 'thechase.skill.v1';

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

export function loadSkill(store: KeyValueStore | null): SkillProfile {
  const out = newSkill();
  if (!store) return out;
  let raw: unknown;
  try {
    raw = JSON.parse(store.getItem(SKILL_KEY) || 'null');
  } catch {
    return out;
  }
  if (!obj(raw)) return out;
  if (num(raw.races) && raw.races >= 0) out.races = Math.floor(raw.races);
  if (obj(raw.areas)) {
    for (const k of RATING_KEYS) {
      const a = raw.areas[k];
      if (obj(a) && num(a.rating) && num(a.races) && a.rating >= 1 && a.rating <= 100)
        out.areas[k] = { rating: a.rating, races: Math.max(1, Math.floor(a.races)) };
    }
  }
  if (obj(raw.laps)) {
    for (const [key, v] of Object.entries(raw.laps)) {
      if (
        obj(v) &&
        num(v.time) &&
        v.time > 0 &&
        typeof v.date === 'string' &&
        (v.where === 'career' || v.where === 'quick') &&
        (v.difficulty === 'pro' || v.difficulty === 'legend')
      )
        out.laps[key] = v as unknown as PersonalLap;
    }
  }
  return out;
}

export function saveSkill(store: KeyValueStore | null, profile: SkillProfile): void {
  if (!store) return;
  try {
    store.setItem(SKILL_KEY, JSON.stringify(profile));
  } catch {
    // Storage full or blocked: the profile lives on for this session.
  }
}
