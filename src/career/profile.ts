/**
 * Driver profiles: a little character for every AI driver. Who they are (age,
 * hometown, nickname, a short bio from how they race and a fact or two) is
 * seeded from the series and car number, so it never changes; how they're
 * doing (this season, their best track type, their history with you) is read
 * from the career. Pure: no DOM.
 */
import type { DriverStyle, TrackKind } from '../sim';
import { driverIn } from '../data/ladder';
import { PLAYER, type Driver } from '../data/roster';
import type { Series } from '../data/tour';
import { FACE_COUNT, faceLook } from './identity';
import { carTeam, playerTeam, seriesOf, type Career, type TeamTag } from './career';
import { knackFor, seasonFor } from './schedule';
import { standings } from './season';

/** Real towns with short-track roots. Places, not trademarks. */
const HOMETOWNS = [
  'Mooresville, NC',
  'Hickory, NC',
  'Owensboro, KY',
  'Bakersfield, CA',
  'Concord, NC',
  'Dawsonville, GA',
  'Hueytown, AL',
  'Emporia, KS',
  'Spartanburg, SC',
  'Bristol, TN',
  'Martinsville, VA',
  'Rockingham, NC',
  'Wausau, WI',
  'Kalispell, MT',
  'Pocatello, ID',
  'Abilene, TX',
  'Tulsa, OK',
  'Joplin, MO',
  'Lebanon, OH',
  'Kokomo, IN',
  'Saginaw, MI',
  'Erie, PA',
  'Glens Falls, NY',
  'Rutland, VT',
  'Bangor, ME',
  'Dubuque, IA',
  'Fargo, ND',
  'Bismarck, ND',
  'Casper, WY',
  'Yuma, AZ',
  'Modesto, CA',
  'Medford, OR',
  'Yakima, WA',
  'Billings, MT',
  'Lafayette, LA',
  'Pensacola, FL',
  'Ocala, FL',
  'Macon, GA',
  'Florence, SC',
  'Roanoke, VA',
];

/** Nicknames by how a driver races. */
const NICKNAMES: Record<DriverStyle, readonly string[]> = {
  clean: ['Smooth', 'The Professor', 'Silk', 'Steady', 'The Surgeon', 'Ice'],
  aggressive: ['The Hammer', 'Bulldozer', 'Wrecking Ball', 'Hot Rod', 'The Intimidator', 'Torch'],
  blocker: ['The Wall', 'Roadblock', 'The Gatekeeper', 'Brick', 'Big Door', 'The Plug'],
  rookie: ['The Kid', 'Rookie', 'Hotshot', 'Sprout', 'Wonder Boy', 'Buckshot'],
};

/** How they race, in a sentence or two. */
const STYLE_LINES: Record<DriverStyle, readonly string[]> = {
  clean: [
    'Clean and patient. Rarely leaves a mark on anyone and saves the best for the last ten laps.',
    'Races you the way they want to be raced. Gives room, expects it back.',
  ],
  aggressive: [
    'A hard charger who will move you for a spot and won’t apologize after.',
    'Short fuse, heavy right foot. Bump them and expect it back.',
  ],
  blocker: [
    'Hard to pass. Takes the inside and dares you to go around.',
    'Guards the bottom like it’s money. Pick your spot early.',
  ],
  rookie: [
    'Fast but raw. Still learning when to give a spot and when to fight.',
    'All pace, no patience yet. Leaves the door open late in a run.',
  ],
};

/** Small things that make a driver a person. */
const FACTS = [
  'Learned to drive on the family farm before they could reach the pedals.',
  'Still drives a 20 year old pickup to the track.',
  'Works in the team’s shop during the week.',
  'Third generation racer. Grandpa ran the local dirt track.',
  'A former go-kart champion in three states.',
  'Keeps a lucky two dollar bill taped to the dash.',
  'Turned down a college baseball scholarship to race.',
  'Builds model cars between races.',
  'Never misses the Friday night fish fry before a race.',
  'Was a high school wrestling champion.',
  'Sold their first car to pay for a season of entry fees.',
  'Swept floors at a body shop to get a ride.',
  'Coaches a youth go-kart league in the off season.',
  'Hunts every November and plans the schedule around it.',
  'Has a dog named after their first winning track.',
  'Paints their own helmet every season.',
  'Grew up three miles from a dirt oval and heard it every Saturday.',
  'Got their start racing lawn mowers at the county fair.',
  'Eats the same gas station breakfast before every race.',
  'Writes the lap they want to run on tape inside the steering wheel.',
];

const KIND_WORDS: Record<TrackKind, string> = {
  short: 'short tracks',
  intermediate: 'intermediates',
  superspeedway: 'superspeedways',
};
const KINDS: readonly TrackKind[] = ['short', 'intermediate', 'superspeedway'];

/**
 * First names in the pools that read as women's names: their portraits skip
 * the beard and mustache faces and take longer hair.
 */
const SOFT_NAMES = new Set([
  'Ada',
  'Bea',
  'Birdie',
  'Callie',
  'Dani',
  'Delia',
  'Dot',
  'Em',
  'Fay',
  'Ivy',
  'Jo',
  'Jolene',
  'June',
  'Junie',
  'Keely',
  'Lark',
  'Mabel',
  'Mae',
  'Nell',
  'Opal',
  'Pia',
  'Reba',
  'Rue',
  'Sadie',
  'Tess',
  'Vera',
  'Vi',
  'Willa',
]);

/** A portrait for a driver: any face, or one that fits a woman's name. */
function faceFor(first: string, r: number): number {
  const start = Math.floor(r * FACE_COUNT);
  if (!SOFT_NAMES.has(first)) return start;
  for (let k = 0; k < FACE_COUNT; k++) {
    const i = (start + k) % FACE_COUNT;
    const f = faceLook(i);
    if (f.beard === 0 && (f.hair === 2 || f.hair === 3)) return i;
  }
  return start;
}

/** A small seeded pick: the same series, number and salt always give the same answer. */
function seeded(series: Series, num: string, salt: number): number {
  let h = 2166136261;
  for (const ch of `${series.id}|${num}|${salt}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const pickOf = <T>(list: readonly T[], r: number): T => list[Math.floor(r * list.length)] as T;

/** Who a driver is. The same every time for a series and car number. */
export interface DriverBio {
  num: string;
  first: string;
  last: string;
  nickname: string;
  age: number;
  hometown: string;
  /** Seasons in this series, counting this one. */
  seasons: number;
  /** The portrait's face index (`faceLook`). */
  face: number;
  /** How they race, in a sentence. */
  style: string;
  facts: string[];
  rating: number;
  styleId: DriverStyle;
}

export function driverBio(series: Series, d: Driver): DriverBio {
  const r = (salt: number) => seeded(series, d.number, salt);
  const young = d.style === 'rookie';
  // Older in the higher series and among the best; rookies are young anywhere.
  const age = young
    ? 18 + Math.floor(r(1) * 5)
    : 21 + series.tier * 2 + Math.floor(d.rating * 2) + Math.floor(r(1) * 9);
  const seasons = young ? 1 : Math.max(1, Math.min(age - 19, 1 + Math.floor(r(2) * 9)));
  const fact1 = Math.floor(r(6) * FACTS.length);
  const fact2 = (fact1 + 1 + Math.floor(r(7) * (FACTS.length - 1))) % FACTS.length;
  return {
    num: d.number,
    first: d.first,
    last: d.last,
    nickname: pickOf(NICKNAMES[d.style], r(3)),
    age,
    hometown: pickOf(HOMETOWNS, r(4)),
    seasons,
    face: faceFor(d.first, r(8)),
    style: pickOf(STYLE_LINES[d.style], r(5)),
    facts: [FACTS[fact1] as string, FACTS[fact2] as string],
    rating: d.rating,
    styleId: d.style,
  };
}

/** How their season is going and what they are to you. */
export interface DriverForm {
  /** Place in the points, or null before the first race. */
  place: number | null;
  points: number;
  wins: number;
  top5: number;
  starts: number;
  /** Best finish this season, or null before they've raced. */
  best: number | null;
  /** The last few finishes, oldest first. */
  recent: number[];
  /** The track type they're best and worst at (the same all career). */
  strong: TrackKind;
  weak: TrackKind;
  team: TeamTag | null;
  teammate: boolean;
  rival: boolean;
  /** Races this season they finished ahead of you, and behind (your series only). */
  ahead: number;
  behind: number;
}

export function driverForm(career: Career, series: Series, num: string): DriverForm {
  const season = seasonFor(career, series);
  const table = standings(season);
  const i = table.findIndex((s) => s.num === num);
  const row = table[i];
  const finishes = season.results.map((r) => r.order.indexOf(num) + 1).filter((f) => f > 0);
  const knack = KINDS.map((k) => ({ k, v: knackFor(career.seed, series, num, k) })).sort(
    (a, b) => b.v - a.v,
  );
  const mine = series.id === career.seriesId;
  let ahead = 0;
  let behind = 0;
  if (mine) {
    for (const r of season.results) {
      const them = r.order.indexOf(num);
      const me = r.order.indexOf(PLAYER.number);
      if (them < 0 || me < 0) continue;
      if (them < me) ahead++;
      else behind++;
    }
  }
  const team = carTeam(career, num, series);
  return {
    place: row && season.results.length > 0 ? i + 1 : null,
    points: row?.points ?? 0,
    wins: row?.wins ?? 0,
    top5: row?.top5 ?? 0,
    starts: finishes.length,
    best: finishes.length ? Math.min(...finishes) : null,
    recent: finishes.slice(-5),
    strong: knack[0]?.k ?? 'intermediate',
    weak: knack[knack.length - 1]?.k ?? 'intermediate',
    team,
    teammate: mine && team !== null && team.name === playerTeam(career).name,
    rival: mine && career.fans.rivals.some((r) => r.num === num),
    ahead,
    behind,
  };
}

/** The whole profile, or null for your own car or a number the series doesn't have. */
export function driverProfile(
  career: Career,
  num: string,
  series: Series = seriesOf(career),
): { bio: DriverBio; form: DriverForm } | null {
  if (num === PLAYER.number) return null;
  const d = driverIn(series, num);
  if (!d) return null;
  return { bio: driverBio(series, d), form: driverForm(career, series, num) };
}

/** "Best at short tracks, weakest on superspeedways." */
export function knackLine(form: DriverForm): string {
  return `Best at ${KIND_WORDS[form.strong]}, weakest at ${KIND_WORDS[form.weak]}.`;
}

/** Where they stand with you, in a line, or '' when there's nothing between you. */
export function withYouLine(form: DriverForm): string {
  const parts: string[] = [];
  if (form.rival) parts.push('Your rival: they’ll race you harder and won’t give room.');
  if (form.teammate) parts.push('Your teammate.');
  const runs = form.ahead + form.behind;
  if (runs > 0) {
    const lead =
      form.ahead > form.behind
        ? `They lead you ${form.ahead} to ${form.behind} this season.`
        : form.ahead < form.behind
          ? `You lead them ${form.behind} to ${form.ahead} this season.`
          : `Even at ${form.ahead} each this season.`;
    parts.push(lead);
  }
  return parts.join(' ');
}
