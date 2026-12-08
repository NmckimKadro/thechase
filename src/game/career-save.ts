/**
 * The career on the device. Saved after every race and every change in the hub
 * under one key, with a version so later builds can migrate old saves instead
 * of throwing them away.
 */
import { CAREER_VERSION, newTotals, type Career } from '../career/career';
import { seriesById } from '../data/ladder';
import { PLAYER } from '../data/roster';
import { NATIONAL_SERIES, PREMIER_SERIES, TRUCK_SERIES } from '../data/series';
import { PLAYER_TEAM_ID, STARTER_TEAMS } from '../data/tour';
import type { KeyValueStore } from './settings';

export const CAREER_KEY = 'thechase.career.v1';

/** Team names before save version 5, Truck then National then Premier, best first. */
const OLD_SERIES_TEAMS = [
  'Anchor Point Racing',
  'Bluff City Motorsports',
  'Bonfire Racing',
  'Broken Spoke Racing',
  'Canebrake Motorsports',
  'Cardinal Lane Racing',
  'Copper Ridge Racing',
  'Crescent Motorsports',
  'Driftwood Racing',
  'Elm Street Speed',
  'Four Corners Racing',
  'Granite State Motorsports',
  'High Desert Racing',
  'Ironhorse Motorsports',
  'Kingfisher Speed',
  'Long Haul Racing',
  'Midnight Oil Racing',
  'Millstone Motorsports',
  'Mountain Laurel Racing',
  'Night Train Racing',
  'Northwind Motorsports',
  'Ozark Speed',
  'Palmetto Racing',
  'Piedmont Motorsports',
  'Red Clay Racing',
  'Rolling Thunder Speed',
  'Saltmarsh Racing',
  'Silver Creek Motorsports',
  'Six Mile Racing',
  'Stillwater Motorsports',
  'Blue Ridge Racing',
  'Cypress Bend Racing',
  'Ember Motorsports',
  'Hickory Hill Racing',
  'Gold Coast Speed',
  'Sweetwater Racing',
  'Tall Pines Motorsports',
];

/** Old team names to the names that replaced them in save version 5. */
const RENAMED: Record<string, string> = {
  'Kettle Creek Racing': 'Cousin-in-Law Motorsports',
  'Low Gap Speed': 'Van Halt Motorsports',
  'Cardinal Hill Racing': 'Kitchen Racing',
  'Ashby Motorsports': 'Venturetti Motorsports',
  'Redline Works': 'Rev Up Racing',
  'Bayou Speed': 'Peak Racing Group',
  'Northstar Racing': 'Kimball Racing',
  'Hollis Brothers': 'Turbo Motorsports',
  'Tri-County Racing': 'Mulligan Racing',
  'Switchback Motorsports': 'Country Clubb Racing',
  'Prairie Fire Racing': 'Slow Track Racing',
  ...Object.fromEntries(
    OLD_SERIES_TEAMS.map((old, i) => {
      const ladder = [TRUCK_SERIES, NATIONAL_SERIES, PREMIER_SERIES];
      const sizes = ladder.map((s) => s.teams.length);
      let k = i;
      let s = 0;
      while (s < sizes.length - 1 && k >= (sizes[s] ?? 0)) k -= sizes[s++] ?? 0;
      return [old, ladder[s]?.teams[k]?.name ?? old];
    }),
  ),
};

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
  // 4 → 5: team contracts. Teams got new names (nods to real teams); the
  // career gets a contract with its team, up at the end of this season, and
  // no remembered shops yet.
  4: (old) => {
    const name = typeof old.team === 'string' ? (RENAMED[old.team] ?? old.team) : '';
    const seriesId = typeof old.seriesId === 'string' ? old.seriesId : 'regional';
    const series = seriesById(seriesId);
    const team =
      STARTER_TEAMS.find((t) => t.name === name) ?? series?.teams.find((t) => t.name === name);
    return {
      ...old,
      team: team?.name ?? name,
      contract: {
        seriesId,
        teamId: team?.id ?? PLAYER_TEAM_ID,
        teamName: team?.name ?? name,
        seasons: 1,
      },
      teamShops: {},
    };
  },
  // 5 → 6: sponsors pay only for a finish goal the driver picks (Easy, Regular
  // or Hard). The old race fee folds into the goal's pay; every deal is a
  // middling sponsor.
  5: (old) => {
    const sponsor =
      old.sponsor && typeof old.sponsor === 'object'
        ? (old.sponsor as Record<string, unknown>)
        : null;
    const num = (v: unknown) => (typeof v === 'number' ? v : 0);
    const { perRace, ...rest } = sponsor ?? {};
    return {
      ...old,
      sponsor: sponsor
        ? { ...rest, bonus: Math.max(1, num(sponsor.bonus) + num(perRace)), level: 0.3 }
        : null,
      goalPick: 'regular',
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
    (obj(d.sponsor) || d.sponsor === null) &&
    (d.goalPick === 'easy' || d.goalPick === 'regular' || d.goalPick === 'hard') &&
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
    typeof d.team === 'string' &&
    obj(d.contract) &&
    typeof d.contract.teamId === 'string' &&
    typeof d.contract.seriesId === 'string' &&
    num(d.contract.seasons) &&
    obj(d.teamShops)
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
