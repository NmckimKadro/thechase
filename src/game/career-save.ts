/**
 * The career on the device. Saved after every race and every change in the hub
 * under one key, with a version so later builds can migrate old saves instead
 * of throwing them away.
 */
import { CAREER_VERSION, newTotals, type Career } from '../career/career';
import { PLAYER } from '../data/roster';
import type { KeyValueStore } from './settings';

export const CAREER_KEY = 'thechase.career.v1';

/**
 * Upgrades from each older version, keyed by the version they upgrade from.
 * A change to the Career shape bumps CAREER_VERSION and adds a step here.
 */
const MIGRATIONS: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {
  // 1 → 2: career totals. Rebuilt from the current season's results and the
  // past seasons' wins; laps led, passes and earnings start counting now.
  1: (old) => {
    const results =
      (old.season as { results?: { order?: unknown[] }[] } | undefined)?.results ?? [];
    const history = Array.isArray(old.history) ? (old.history as { wins?: unknown }[]) : [];
    const totals = newTotals();
    for (const r of results) {
      const pos = (Array.isArray(r.order) ? r.order.indexOf(PLAYER.number) : -1) + 1;
      if (pos <= 0) continue;
      totals.starts++;
      if (pos === 1) totals.wins++;
      if (pos <= 5) totals.top5++;
      if (pos <= 10) totals.top10++;
    }
    for (const h of history) totals.wins += typeof h.wins === 'number' ? h.wins : 0;
    return { ...old, totals };
  },
  // 2 → 3: the driver's name, face and team from the New career screen. Older
  // careers have no name (screens say "You") and drove for Kettle Creek.
  2: (old) => ({
    ...old,
    name: { first: '', last: '' },
    face: 0,
    team: 'Kettle Creek Racing',
  }),
  // 3 → 4: money becomes Chase Cash, like Retro Bowl's coaching credits: 1 CC
  // for every $1,000 (bank, earnings, the chief's salary, the sponsor deal).
  3: (old) => {
    const cc = (v: unknown) => (typeof v === 'number' ? Math.round(v / 1000) : v);
    const obj = (v: unknown) =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined;
    const totals = obj(old.totals);
    const chief = obj(old.chief);
    const sponsor = obj(old.sponsor);
    return {
      ...old,
      money: cc(old.money),
      totals: totals ? { ...totals, earnings: cc(totals.earnings) } : old.totals,
      chief: chief ? { ...chief, salary: cc(chief.salary) } : old.chief,
      sponsor: sponsor
        ? { ...sponsor, perRace: cc(sponsor.perRace), bonus: cc(sponsor.bonus) }
        : old.sponsor,
    };
  },
};

export function saveCareer(store: KeyValueStore | null, career: Career): boolean {
  if (!store) return false;
  try {
    store.setItem(CAREER_KEY, JSON.stringify(career));
    return true;
  } catch {
    return false;
  }
}

export function clearCareer(store: KeyValueStore | null): void {
  if (!store) return;
  try {
    store.setItem(CAREER_KEY, '');
  } catch {
    // Nothing to clear.
  }
}

/** Bring a saved career up to the current version, or null if it can't be. */
export function migrateCareer(raw: unknown): Career | null {
  if (!raw || typeof raw !== 'object') return null;
  let data = raw as Record<string, unknown>;
  let version = typeof data.version === 'number' ? data.version : 0;
  while (version < CAREER_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return null;
    data = step(data);
    version++;
    data.version = version;
  }
  if (version !== CAREER_VERSION) return null;
  return isCareer(data) ? data : null;
}

function isCareer(d: Record<string, unknown>): d is Career & Record<string, unknown> {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
  const season = d.season;
  const driver = d.driver;
  const shop = d.shop;
  const fans = d.fans;
  return (
    num(d.seed) &&
    num(d.year) &&
    num(d.money) &&
    (d.difficulty === 'rookie' || d.difficulty === 'pro' || d.difficulty === 'legend') &&
    (d.length === 'short' || d.length === 'medium' || d.length === 'long') &&
    typeof d.seriesId === 'string' &&
    obj(season) &&
    Array.isArray(season.results) &&
    obj(driver) &&
    obj(driver.ratings) &&
    obj(driver.progress) &&
    num(driver.age) &&
    obj(shop) &&
    obj(shop.facilities) &&
    obj(d.sponsor) &&
    obj(fans) &&
    Array.isArray(fans.rivals) &&
    Array.isArray(d.history) &&
    obj(d.totals) &&
    num(d.totals.starts) &&
    num(d.totals.wins) &&
    obj(d.name) &&
    typeof d.name.first === 'string' &&
    typeof d.name.last === 'string' &&
    num(d.face) &&
    typeof d.team === 'string'
  );
}

export function loadCareer(store: KeyValueStore | null): Career | null {
  if (!store) return null;
  try {
    const raw = store.getItem(CAREER_KEY);
    if (!raw) return null;
    return migrateCareer(JSON.parse(raw));
  } catch {
    return null;
  }
}
