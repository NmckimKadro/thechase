/**
 * The career on the device. Saved after every race and every change in the hub
 * under one key, with a version so later builds can migrate old saves instead
 * of throwing them away.
 */
import { CAREER_VERSION, newTotals, type Career } from '../career/career';
import { seriesById } from '../data/ladder';
import { OLD_REGIONAL_NUMBERS, PLAYER } from '../data/roster';
import { OLD_NUMBERS } from '../data/series';
import { teamSeat } from '../career/contracts';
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

/**
 * The Truck, National and Premier teams in save versions 5 and 6, best first.
 * Version 7 gave every team its real team's car numbers, which added teams
 * and replaced two Truck teams (`RENAMED_7`).
 */
const V5_TEAMS: readonly (readonly string[])[] = [
  [
    'LokiSport Racing',
    'Trident Garage',
    'Bush League Motorsports',
    'Nephew Motorsports',
    'Mac Hill Racing',
    'Holstein Friesian Racing',
    'Hat Trick Racing',
    'Rackety Racing',
    'Resume Brothers Racing',
    'CR8 Motorsports',
    'Fraction 23 Racing',
  ],
  [
    'Senior Motorsports',
    'Cowlick Racing',
    'Scavenger Hunt Racing',
    'Big Engine Racing',
    'Hoss Factory Racing',
    'Their Motorsports',
    'Beta Prime Racing',
    'SS Yellowlight Racing',
    'Norseman Motorsports',
    'DMV Racing',
    'RSVP Racing',
    "Old's Motorsports",
    'Gas Can Racing',
  ],
  [
    "Captain's Racing",
    'Hen House Motorsports',
    'Coach Gibb Racing',
    '27/14 Racing',
    'Pithouse Racing',
    'Childers Racing',
    'RFD Racing',
    'Heirloom Motor Club',
    'Timber Brothers Racing',
    'Back Row Motorsports',
    'Steeple Motorsports',
    'Drive Fast Motorsports',
    'Tire Wear Racing',
  ],
];

/** A team's id from its name, as series.ts makes it. */
const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Truck teams replaced in save version 7. */
const RENAMED_7: Record<string, string> = {
  'Hat Trick Racing': 'Cowlick Racing',
  'Fraction 23 Racing': 'Back Row Motorsports',
};

/**
 * Teams renamed after save version 8, old name to new. Their ids stay the old
 * names' slugs, so only the names a save shows change (`renameTeams`).
 */
const RENAMED_9: Record<string, string> = {
  'Coach Gibb Racing': 'Average Joe Racing',
  'Childers Racing': 'Grandchild Racing',
  '27/14 Racing': '7/11 Racing',
};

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
      const sizes = V5_TEAMS.map((names) => names.length);
      let k = i;
      let s = 0;
      while (s < sizes.length - 1 && k >= (sizes[s] ?? 0)) k -= sizes[s++] ?? 0;
      return [old, V5_TEAMS[s]?.[k] ?? old];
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
    // Teams version 7 replaced are looked up by their new name; the id stays
    // the version 5 one until the step to 7 renames it.
    const look = RENAMED_9[name] ?? RENAMED_7[name] ?? name;
    const team =
      STARTER_TEAMS.find((t) => t.name === name) ?? series?.teams.find((t) => t.name === look);
    const id = team && look !== name ? slug(name) : team?.id;
    return {
      ...old,
      team: name,
      contract: {
        seriesId,
        teamId: id ?? PLAYER_TEAM_ID,
        teamName: name,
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
  // 6 → 7: every team runs its real team's car numbers. Car numbers in the
  // season's results, rivals and past champions move to the new ones, two
  // Truck teams that were replaced become the teams that took their place, and
  // the player runs the team's number.
  6: (old) => {
    const obj = (v: unknown) =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined;
    const mapFor = (seriesId: unknown): Readonly<Record<string, string>> =>
      seriesId === 'regional' ? OLD_REGIONAL_NUMBERS : (OLD_NUMBERS[String(seriesId)] ?? {});
    const remap = (seriesId: unknown) => {
      const m = mapFor(seriesId);
      return (n: unknown) => (typeof n === 'string' ? (m[n] ?? n) : n);
    };
    const list = (v: unknown, f: (n: unknown) => unknown) => (Array.isArray(v) ? v.map(f) : v);
    const season = obj(old.season);
    const inSeason = remap(season?.seriesId ?? old.seriesId);
    const fans = obj(old.fans);
    const inSeries = remap(old.seriesId);
    const contract = obj(old.contract);
    const oldTeam = typeof contract?.teamName === 'string' ? contract.teamName : '';
    const teamName = RENAMED_7[oldTeam] ?? oldTeam;
    const teamId = RENAMED_7[oldTeam] ? slug(teamName) : contract?.teamId;
    const shops = obj(old.teamShops) ?? {};
    const teamShops = Object.fromEntries(
      Object.entries(shops).map(([key, shop]) => {
        const [series, id] = key.split('/');
        const renamed = Object.keys(RENAMED_7).find((n) => slug(n) === id);
        return [renamed ? `${series}/${slug(RENAMED_7[renamed] ?? renamed)}` : key, shop];
      }),
    );
    return {
      ...old,
      season: season
        ? {
            ...season,
            results: list(season.results, (r) => {
              const res = obj(r);
              return res
                ? { ...res, order: list(res.order, inSeason), led: list(res.led, inSeason) }
                : r;
            }),
          }
        : old.season,
      fans: fans
        ? {
            ...fans,
            rivals: list(fans.rivals, (r) => {
              const rival = obj(r);
              return rival ? { ...rival, num: inSeries(rival.num) } : r;
            }),
          }
        : old.fans,
      history: list(old.history, (h) => {
        const past = obj(h);
        return past ? { ...past, champion: remap(past.seriesId)(past.champion) } : h;
      }),
      team: RENAMED_7[String(old.team)] ?? old.team,
      contract: contract ? { ...contract, teamId, teamName } : old.contract,
      teamShops,
      number:
        teamSeat(String(contract?.seriesId ?? old.seriesId), String(teamId ?? '')) ?? PLAYER.number,
    };
  },
  // 7 → 8: teams pay a salary each season instead of a signing bonus. The
  // deal the career is on was signed for a bonus, so it pays no salary.
  7: (old) => {
    const contract =
      old.contract && typeof old.contract === 'object'
        ? (old.contract as Record<string, unknown>)
        : null;
    return { ...old, contract: contract ? { ...contract, salary: 0 } : old.contract };
  },
  // 8 → 9: no more tire wear (Nolan, 2026-12-08). The tire saving rating goes,
  // and a crew chief who specialized in it now specializes in racecraft.
  8: (old) => {
    const obj = (v: unknown) =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined;
    const driver = obj(old.driver);
    const drop = (r: unknown) => {
      const o = obj(r);
      if (!o) return r;
      const rest = { ...o };
      delete rest.tireSaving;
      return rest;
    };
    const fix = (c: unknown) => {
      const chief = obj(c);
      return chief && chief.specialty === 'tireSaving' ? { ...chief, specialty: 'racecraft' } : c;
    };
    return {
      ...old,
      driver: driver
        ? { ...driver, ratings: drop(driver.ratings), progress: drop(driver.progress) }
        : old.driver,
      chief: fix(old.chief),
    };
  },
  // 9 → 10: ratings go 0 to 100 (Nolan, 2026-12-09). Stars and a progress bar
  // become one number: 70 is three stars, 12 points a star, and a full bar
  // half a star (6 points).
  9: (old) => {
    const obj = (v: unknown) =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined;
    const driver = obj(old.driver);
    const ratings = obj(driver?.ratings);
    if (!driver || !ratings) return old;
    const progress = obj(driver.progress) ?? {};
    const points: Record<string, number> = {};
    for (const [k, v] of Object.entries(ratings)) {
      const stars = typeof v === 'number' ? v : 1.5;
      const p = typeof progress[k] === 'number' ? (progress[k] as number) : 0;
      points[k] = Math.min(100, Math.max(1, 70 + (stars - 3) * 12 + p * 6));
    }
    const rest: Record<string, unknown> = { ...driver, ratings: points };
    delete rest.progress;
    return { ...old, driver: rest };
  },
  // 10 → 11: the fan zone shop is gone (Nolan, 2026-12-09: fans come from
  // results and interviews), fans keep a streak, and a post-race interview
  // can wait for an answer.
  10: (old) => {
    const obj = (v: unknown) =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined;
    const noZone = (v: unknown) => {
      const o = obj(v);
      if (!o) return v;
      const rest = { ...o };
      delete rest.fanZone;
      return rest;
    };
    const shop = (v: unknown) => {
      const s = obj(v);
      if (!s) return v;
      return {
        ...s,
        facilities: noZone(s.facilities),
        wear: noZone(s.wear),
        upgradedIn: noZone(s.upgradedIn),
      };
    };
    const teamShops = obj(old.teamShops) ?? {};
    const fans = obj(old.fans);
    return {
      ...old,
      shop: shop(old.shop),
      teamShops: Object.fromEntries(Object.entries(teamShops).map(([k, v]) => [k, shop(v)])),
      fans: fans ? { ...fans, streak: 0 } : old.fans,
      interview: null,
    };
  },
  // 11 → 12: the setup number became tight or loose (Nolan, 2026-12-18); its
  // guess and notebook don't carry over.
  11: (old) => {
    const rest = { ...old };
    delete rest.setupGuess;
    delete rest.setupBook;
    return rest;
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
  return isCareer(data) ? renameTeams(data) : null;
}

/** A career with its team's current name, for teams renamed since it was saved. */
function renameTeams(career: Career): Career {
  const name = (n: string) => RENAMED_9[n] ?? n;
  const teamName = career.contract.teamName;
  if (name(career.team) === career.team && name(teamName) === teamName) return career;
  return {
    ...career,
    team: name(career.team),
    contract: { ...career.contract, teamName: name(teamName) },
  };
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
    typeof d.number === 'string' &&
    obj(d.contract) &&
    typeof d.contract.teamId === 'string' &&
    typeof d.contract.seriesId === 'string' &&
    num(d.contract.seasons) &&
    num(d.contract.salary) &&
    obj(d.teamShops) &&
    // The owner's goal (added without a version bump: missing is worked out).
    (d.owner === undefined || (obj(d.owner) && num(d.owner.goal) && num(d.owner.misses)))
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
