/**
 * A career: everything that carries from race to race, as plain data so it
 * saves as JSON. `raceSetup` builds the next race from it; `finishRace` folds a
 * finished race back in (points, money, ratings, fans); `closeSeason` runs the
 * off-season (salary, upkeep, aging) and starts the next year.
 */
import {
  chiefQuality,
  combineSetups,
  NEUTRAL_CAR,
  setupMatters,
  tuning,
  playerCar,
  position,
  startingGrid,
  type Difficulty,
  type DriverTraits,
  type GridEntry,
  type RaceConfig,
  type RaceState,
  type LaneSetup,
  type Track,
  type TrackKind,
} from '../sim';
import { TEAM_STRENGTH_SPEED, teamStrength } from '../data/team-strengths';

const { SETUP } = tuning;
import { PLAYER, STAR_PACE, STAR_PAR } from '../data/roster';
import { seriesById, seriesTrack } from '../data/ladder';
import { earningsFor } from '../data/purse';
import { lapsFor, type RaceLength } from '../data/race-length';
import { starterTeam, type DriverName, type Identity } from './identity';
import {
  REGIONAL_TOUR,
  STARTER_TEAMS,
  seriesDrivers,
  teamOf,
  teamRating,
  shopAverage,
  type Facilities,
  type SeasonRace,
  type Series,
  type Team,
} from '../data/tour';
import {
  boostedRatings,
  chiefGrowth,
  chiefSetup,
  CREW_CHIEF,
  salaryFor as chiefSalaryFor,
  SPECIALTIES,
  starterChief,
  type CrewChief,
} from './crew-chief';
import {
  applyGrowth,
  overall,
  driverSetup,
  endSeason as ageDriver,
  newDriver,
  raceGrowth,
  ratingFor,
  RATING_KEYS,
  shown,
  trackRating,
  type DriverCareer,
  type RatingKey,
} from './driver';
import {
  carSetup,
  FACILITY_KEYS,
  newShop,
  UPGRADE_COST,
  seasonUpkeep,
  shopBills,
  teamCarPace,
  type FacilityKey,
  type Shop,
} from './facilities';
import { applySilly, followNumbers, rosterSeries, seatsOf, type RosterState } from './silly-season';
import { afterRace, appeal, newFans, rivalNumbers, type FanState } from './fans';
import { ownerGoal, ownerVerdict, type OwnerState, type OwnerVerdict } from './owner';
import {
  aiBalance,
  balanceBase,
  balanceKey,
  BALANCE,
  crewCall,
  crewError,
  feelWords,
  idealFor,
  noteAfter,
  readLevel,
  weatherFor,
  weatherWords,
  type BalanceNote,
} from './balance';
import {
  answerEffects,
  applyAnswer,
  INTERVIEW,
  answerCash,
  comebackFor,
  interviewFor,
  noteSeen,
  preRaceInterview,
  quoteOf,
  type BigWeekend,
  type Interview,
  type LastQuote,
  type PointsNote,
  type InterviewAnswer,
} from './interview';
import {
  teamBoard,
  teamMake,
  teamStars,
  teamOffers,
  teamSeat,
  type Contract,
  type TeamRow,
} from './contracts';
import type { MakeId } from '../data/makes';
import {
  addResult,
  chasePicture,
  champion,
  newSeason,
  nextRace,
  pointsFor,
  pointsPosition,
  raceResult,
  seasonOver,
  seasonRank,
  standings,
  type Season,
} from './season';
import {
  goalMet,
  raceGoals,
  sponsorOffers,
  sponsorPay,
  type GoalLevel,
  type SponsorDeal,
  type SponsorGoal,
} from './sponsor';

export const CAREER_VERSION = 12;

export const CAREER = {
  /** Money at the start of a career. */
  startMoney: 50,
  /** Recent form on the grid: the last few finishes count as up to this many stars either way. */
  formRaces: 3,
  formStars: 1.25,
  /** Leaving a team: the share of what you paid for its shop levels that it pays back. */
  buyout: 0.6,
} as const;

export interface SeasonSummary {
  year: number;
  seriesId: string;
  /** Where the player finished in the points. */
  position: number;
  points: number;
  wins: number;
  champion: string;
}

/** Career totals across every season, for the record and the trophy room. */
export interface CareerTotals {
  starts: number;
  wins: number;
  top5: number;
  top10: number;
  lapsLed: number;
  passes: number;
  /** Prize money and sponsor pay, before salaries. */
  earnings: number;
}

export function newTotals(): CareerTotals {
  return { starts: 0, wins: 0, top5: 0, top10: 0, lapsLed: 0, passes: 0, earnings: 0 };
}

export interface Career {
  version: typeof CAREER_VERSION;
  seed: number;
  difficulty: Difficulty;
  length: RaceLength;
  year: number;
  seriesId: string;
  season: Season;
  driver: DriverCareer;
  shop: Shop;
  money: number;
  /** The crew chief; null in saves from before every career had one (see `chiefOf`). */
  chief: CrewChief | null;
  /** How many times the hiring list was refreshed this season (missing: none). */
  hires?: number;
  /**
   * The signed sponsor, or null until one is signed: a career starts without
   * one, and a deal that runs out ends at the close of its last season.
   */
  sponsor: SponsorDeal | null;
  /** The sponsor goal picked on Deals for the coming races (save version 6). */
  goalPick: GoalLevel;
  /** Car setup for the coming races, -2 (More low) to 2 (More high); missing is Balanced. */
  setupPick?: number;
  /**
   * Legend careers, tight or loose (balance.ts): the setting picked for the
   * next race, with the race it was picked for (`series/track/year/round`);
   * missing or another race: the crew's suggestion. Save version 12 dropped
   * the setup number's `setupGuess` and `setupBook`.
   */
  balancePick?: { key: string; value: number };
  /** Legend careers: the last race at each track, keyed `series/track`. */
  balanceBook?: Record<string, BalanceNote>;
  fans: FanState;
  history: SeasonSummary[];
  totals: CareerTotals;
  /** The driver's name from the New career screen (empty in saves from before it). */
  name: DriverName;
  /** Face number (`faceLook` in identity.ts). */
  face: number;
  /** The team the player drives for: the starter team, then each team signed with. */
  team: string;
  /**
   * The car number shown for the player (save version 7): the open seat's
   * number of the team signed with (`teamSeat`). Careers from before Dec 16
   * may run a teammate's number; that teammate shows the seat number
   * (`carNumber`).
   */
  number: string;
  /** The deal with that team (save version 5). */
  contract: Contract;
  /**
   * Shops of teams the player has left, keyed `series/team`: the levels paid
   * for stay with the team, and are there again on a return.
   */
  teamShops: Record<string, Shop>;
  /** The post-race interview waiting for an answer, or null (save version 11). */
  interview: Interview | null;
  /** The interview lines used lately, so the next interviews pick others. Missing in older saves. */
  interviewSeen?: string[];
  /** What you said in the last interview you answered, for the callbacks. */
  lastQuote?: LastQuote;
  /** Your last answer as home's headline, until the next race (null: none). */
  news?: Headline | null;
  /** The big weekend already asked about before its race (`year/round`). */
  preAsked?: string;
  /**
   * The team owner's goal for this season and the misses in a row before it
   * (owner.ts). Missing in older saves: `ownerOf` works it out.
   */
  owner?: OwnerState;
  /**
   * Who drives each AI car once a silly season has run (silly-season.ts).
   * Missing: every car still has the driver the game starts it with.
   */
  roster?: RosterState;
}

const NO_DEAL: SponsorDeal = {
  sponsor: { name: '', primary: '', secondary: '', mark: 'dot' },
  bonus: 0,
  level: 0,
  seasons: 0,
};

/** Sponsor offers this year: what they pay grows with the driver and the fans. */
export function careerSponsorOffers(career: Career): SponsorDeal[] {
  const stars = overall(career.driver.ratings);
  return sponsorOffers(career.seed, career.year, appeal(career.fans, stars), seriesOf(career).pay);
}

/** Pick the sponsor goal for the coming races. */
export function pickGoal(career: Career, level: GoalLevel): Career {
  return { ...career, goalPick: level };
}

/** Pick the car setup for the coming races (SETUP: -2 More low to 2 More high). */
export function pickSetup(career: Career, step: number): Career {
  const s = Math.max(-SETUP.steps, Math.min(SETUP.steps, Math.round(step)));
  return { ...career, setupPick: s };
}

/** The player's lane setup for a track: the pick, worked by the crew chief (none on superspeedways). */
export function careerLaneSetup(career: Career, track: Track): LaneSetup | undefined {
  if (!setupMatters(track)) return undefined;
  return { step: career.setupPick ?? 0, quality: chiefQuality(chiefOf(career).stars) };
}

/** Legend careers set the car up tight or loose; the rest use the slider. */
export function usesBalance(career: Career): boolean {
  return career.difficulty === 'legend';
}

/** The next race's setup as the Setup page shows it, or null without one. */
export interface BalanceView {
  /** The track's notes (`series/track`) and this race's pick (with the year and round). */
  key: string;
  pickKey: string;
  trackName: string;
  /** The knob runs -max (tighter) to +max (looser). */
  max: number;
  /** The weekend's weather, -2 (hot) to 2 (cold), in words too. */
  weather: number;
  sky: string;
  effect: string;
  /** The crew's suggestion, the range they trust, and whether they allowed for the weather. */
  crew: { at: number; lo: number; hi: number; weather: boolean };
  /** How many rounds the crew's guess can be off. */
  error: number;
  /** The setting for this race. */
  pick: number;
  /** How sharp the radio's read is: 0 rough, 1 fair, 2 sharp. */
  read: 0 | 1 | 2;
  /** The last race here, or null. */
  last: BalanceNote | null;
}

/** Everything the next race's setup is made from, with the ideal the screens never show. */
function balanceSetup(career: Career): { view: BalanceView; ideal: number } | null {
  if (!usesBalance(career)) return null;
  const series = seriesOf(career);
  const round = nextRace(series, career.season);
  if (!round) return null;
  const track = seriesTrack(series, round);
  const key = balanceKey(series.id, round.trackId);
  const pickKey = `${key}/${career.year}/${round.round}`;
  const seed = raceSeed(career, round.round);
  const base = balanceBase(career.seed, series.id, round.trackId);
  const weather = weatherFor(seed);
  const chief = chiefOf(career);
  const crewIn = {
    chiefStars: chief.stars,
    specialist: chief.specialty === track.kind,
    team: shopAverage(career.shop.facilities),
    driver: career.driver.ratings[track.kind],
  };
  const crew = crewCall(seed, key, base, weather, crewIn);
  const picked = career.balancePick?.key === pickKey ? career.balancePick.value : null;
  const words = weatherWords(weather);
  return {
    view: {
      key,
      pickKey,
      trackName: track.name,
      max: BALANCE.max,
      weather,
      sky: words.sky,
      effect: words.effect,
      crew,
      error: crewError(crewIn),
      pick: picked ?? crew.at,
      read: readLevel(crewIn.driver, chief.stars),
      last: career.balanceBook?.[key] ?? null,
    },
    ideal: idealFor(base, weather),
  };
}

export function balanceView(career: Career): BalanceView | null {
  return balanceSetup(career)?.view ?? null;
}

/** Pick the setting for the next race (Legend careers). */
export function pickBalance(career: Career, value: number): Career {
  const v = balanceView(career);
  if (!v) return career;
  return {
    ...career,
    balancePick: { key: v.pickKey, value: Math.max(-v.max, Math.min(v.max, Math.round(value))) },
  };
}

/** Sign a sponsor deal (it replaces the one before). */
export function signSponsor(career: Career, deal: SponsorDeal): Career {
  return { ...career, sponsor: { ...deal } };
}

/** The career with new race options (Settings): they count from the next race. */
export function setRaceOptions(
  career: Career,
  opts: { difficulty?: Difficulty; length?: RaceLength },
): Career {
  return {
    ...career,
    difficulty: opts.difficulty ?? career.difficulty,
    length: opts.length ?? career.length,
  };
}

export function newCareer(
  seed: number,
  difficulty: Difficulty,
  length: RaceLength,
  who: Identity = { name: { first: '', last: '' }, face: 0, teamId: '' },
): Career {
  const series = REGIONAL_TOUR;
  const team = starterTeam(who.teamId);
  return {
    version: CAREER_VERSION,
    seed: seed >>> 0,
    difficulty,
    length,
    year: 1,
    seriesId: series.id,
    season: newSeason(series, 1),
    driver: newDriver(),
    shop: newShop(team.facilities),
    money: CAREER.startMoney,
    chief: starterChief(seed >>> 0),
    sponsor: null,
    goalPick: 'regular',
    fans: newFans(),
    interview: null,
    history: [],
    totals: newTotals(),
    name: { first: who.name.first.trim(), last: who.name.last.trim() },
    face: who.face,
    team: team.name,
    number: team.seat,
    contract: {
      seriesId: series.id,
      teamId: team.id,
      teamName: team.name,
      seasons: Math.max(1, who.seasons ?? 1),
      salary: 0,
    },
    teamShops: {},
    owner: { goal: ownerGoal(series.fieldSize, teamStars(series, team.facilities)), misses: 0 },
  };
}

/**
 * A team's own shop, before anything the player bought: the series' team, or a starter team.
 * Owner goals come from it (Dec 16, the playtest critic: upgrading made the owner stricter).
 */
export function baseFacilities(series: Series, teamId: string): Facilities | null {
  return (
    series.teams.find((t) => t.id === teamId)?.facilities ??
    STARTER_TEAMS.find((t) => t.id === teamId)?.facilities ??
    null
  );
}

/**
 * What the shop levels you paid for are worth when you leave the team: `CAREER.buyout` of what
 * those levels cost (Dec 16, the playtest critic: the money stayed with the old team).
 */
export function shopBuyout(shop: Shop, base: Facilities | null): number {
  if (!base) return 0;
  let paid = 0;
  for (const k of FACILITY_KEYS)
    for (let lv = Math.floor(base[k]) + 1; lv <= Math.floor(shop.facilities[k]); lv++)
      paid += UPGRADE_COST[lv] ?? 0;
  return Math.round(paid * CAREER.buyout);
}

/** The owner's goal this season: saved, or (older saves) worked out from the team's shop. */
export function ownerOf(career: Career): OwnerState {
  if (career.owner) return career.owner;
  const series = seriesOf(career);
  return {
    goal: ownerGoal(
      series.fieldSize,
      teamStars(series, baseFacilities(series, career.contract.teamId) ?? career.shop.facilities),
    ),
    misses: 0,
  };
}

/** How the season went against the owner's goal (once it's over, the final word). */
export function careerVerdict(career: Career): OwnerVerdict {
  const series = seriesOf(career);
  const position =
    career.season.results.length > 0 ? seasonRank(series, career.season, PLAYER.number) : 0;
  return ownerVerdict(ownerOf(career), position);
}

/** The crew chief: the hired one, or the half-star chief every career starts with. */
export function chiefOf(career: Career): CrewChief {
  return career.chief ?? starterChief(career.seed);
}

/**
 * Hire a chief from the list: the old one leaves. The season's salary is paid now, in full,
 * whenever in the season you hire (Nolan, Dec 18). Null if you can't pay it.
 */
export function hireChief(career: Career, chief: CrewChief): Career | null {
  if (career.money < chief.salary) return null;
  return { ...career, chief, money: career.money - chief.salary };
}

/** A fresh hiring list, for `CREW_CHIEF.refreshCost`. Null if the player can't pay. */
export function refreshHires(career: Career): Career | null {
  if (career.money < CREW_CHIEF.refreshCost) return null;
  return {
    ...career,
    money: career.money - CREW_CHIEF.refreshCost,
    hires: (career.hires ?? 0) + 1,
  };
}

/** A team as the screens show it: its name and make. */
export interface TeamTag {
  name: string;
  make: MakeId;
}

/** The player's team. */
export function playerTeam(career: Career): TeamTag {
  const c = career.contract;
  return { name: c.teamName, make: teamMake(c.seriesId, c.teamId) };
}

/**
 * The team of a car in the career's series (the player's own team for the
 * player), or null for a car with no team.
 */
export function carTeam(career: Career, num: string, series?: Series): TeamTag | null {
  const own = seriesOf(career);
  if (num === PLAYER.number && (!series || series.id === own.id)) return playerTeam(career);
  const t = teamOf(series ?? own, num);
  return t ? { name: t.name, make: t.make } : null;
}

/** The series the career is racing in this season. */
export function seriesOf(career: Career): Series {
  return rosterSeries(career, seriesById(career.seriesId) ?? REGIONAL_TOUR);
}

/** Any series as the career has it: its drivers where the silly seasons put them. */
export function careerSeries(career: Career, id: string): Series | undefined {
  const s = seriesById(id);
  return s ? rosterSeries(career, s) : undefined;
}

export interface RaceSetup {
  round: SeasonRace;
  track: Track;
  config: RaceConfig;
  /** The picked goal (one of `goals`). */
  goal: SponsorGoal;
  /** The Easy, Regular and Hard goals for this race. */
  goals: Record<GoalLevel, SponsorGoal>;
  /** The player's grid spot, from 1. */
  gridSpot: number;
}

/** Your answer in the news on home, and a rival's comeback to it. */
export interface Headline {
  quote: string;
  track: string;
  /** Said before the race. */
  pre: boolean;
  rival?: { num: string; text: string };
}

/** Where the player stands in the season, for the interview's points questions; null before round 1. */
export function pointsNote(series: Series, season: Season): PointsNote | null {
  const run = season.results.length;
  if (run === 0) return null;
  const table = standings(season);
  const me = table.findIndex((r) => r.num === PLAYER.number);
  const mine = table[me];
  if (!mine) return null;
  const total = series.schedule.length;
  const name = series.name;
  const lead = (rows: { points: number }[], i: number) =>
    i === 0 ? (rows[0]?.points ?? 0) - (rows[1]?.points ?? 0) : 0;
  const behind = (rows: { points: number }[], pts: number) => (rows[0]?.points ?? pts) - pts;
  if (run >= total) {
    return {
      phase: 'over',
      rank: seasonRank(series, season, PLAYER.number),
      behind: 0,
      lead: 0,
      racesLeft: 0,
      series: name,
    };
  }
  const pic = chasePicture(series, season);
  const plain: PointsNote = {
    phase: 'regular',
    rank: me + 1,
    behind: behind(table, mine.points),
    lead: lead(table, me),
    racesLeft: total - run,
    series: name,
  };
  if (!pic) return plain;
  if (pic.stage === 'regular') {
    const left = pic.races - pic.racesRun;
    const line = me < pic.size ? table[pic.size] : table[pic.size - 1];
    return {
      ...plain,
      phase: left <= INTERVIEW.bubbleRaces ? 'cutoff' : 'regular',
      racesLeft: left,
      cutoff: pic.size,
      gap: mine.points - (line?.points ?? 0),
    };
  }
  const at = pic.table.findIndex((r) => r.num === PLAYER.number);
  const row = pic.table[at];
  if (pic.racesRun === 0)
    return row
      ? { ...plain, phase: 'made', rank: at + 1, behind: 0, lead: 0, racesLeft: pic.races }
      : { ...plain, phase: 'missed', racesLeft: pic.races };
  if (!row) return { ...plain, phase: 'out', racesLeft: pic.races - pic.racesRun };
  return {
    phase: 'chase',
    rank: at + 1,
    behind: behind(pic.table, row.points),
    lead: lead(pic.table, at),
    racesLeft: pic.races - pic.racesRun,
    cutoff: pic.size,
    series: name,
  };
}

/** The next race's big weekend (asked about before it), or null for an ordinary one. */
export function bigWeekend(series: Series, season: Season): BigWeekend | null {
  const run = season.results.length;
  const total = series.schedule.length;
  if (run >= total) return null;
  if (run === 0) return 'opener';
  if (series.chase && run === series.chase.regular - 1) return 'cutoff';
  if (series.chase && run === series.chase.regular) return 'chase';
  if (run === total - 1) return 'finale';
  return null;
}

/** The pre-race question for the next race, or null (no big weekend, or already asked). */
export function preRaceFor(career: Career): Interview | null {
  const series = seriesOf(career);
  const weekend = bigWeekend(series, career.season);
  const round = nextRace(series, career.season);
  if (!weekend || !round) return null;
  if (career.preAsked === `${career.year}/${round.round}`) return null;
  const note = pointsNote(series, career.season);
  return preRaceInterview(
    {
      weekend,
      track: seriesTrack(series, round).name,
      year: career.year,
      ...(note ? { points: note } : {}),
    },
    (raceSeed(career, round.round) ^ 0x7f4a7c15) >>> 0,
    career.interviewSeen,
  );
}

/** Put the pre-race question in front of the driver: it waits like the post-race one. */
export function askBeforeRace(career: Career): Career {
  const iv = preRaceFor(career);
  const round = nextRace(seriesOf(career), career.season);
  if (!iv || !round) return career;
  return {
    ...career,
    interview: iv,
    preAsked: `${career.year}/${round.round}`,
    interviewSeen: noteSeen(career.interviewSeen, iv),
  };
}

/** A number per race from the career seed, the year and the round. */
function raceSeed(career: Career, round: number): number {
  return (Math.imul(career.seed ^ 0x9e3779b9, 31) + career.year * 1009 + round * 7919) >>> 0;
}

/** AI drivers' traits for the race, with each car's pace from its team's shops. */
export function aiTraitsWithCars(
  drivers: readonly { rating: number; style: DriverTraits['style'] }[],
  teamRatings: readonly number[],
): DriverTraits[] {
  const pace = teamCarPace(drivers.map((d, i) => ({ team: teamRatings[i] ?? 3, stars: d.rating })));
  return drivers.map((d, i) => ({ rating: d.rating, style: d.style, car: pace[i] ?? 0 }));
}

/**
 * An AI car in a career race, built by the same rules as yours (Nolan, Dec 10: "same rules,
 * skill by stars"; Dec 18: the AI's cars were missing what yours gets, so a top team's
 * teammate ran 1.5% slower in the same car): its team's shops as speed and grip, a crew chief
 * as good as the team (half its shop level in stars, a specialty seeded by the team), the
 * team's strength at this kind of track, and its driver's rating as grip. `car` is the top
 * speed's share over a stock car (the chase race's pace), `grip` the corner grip's multiple.
 */
export function aiCareerCar(
  team: Team | undefined,
  stars: number,
  kind: TrackKind,
): { car: number; grip: number } {
  const facilities = team?.facilities ?? { engine: 3, chassis: 3, body: 3 };
  const shops = carSetup(facilities);
  const rating = ratingFor(Math.min(5, Math.max(0.5, stars)));
  const driver = driverSetup(
    {
      short: rating,
      intermediate: rating,
      superspeedway: rating,
      drafting: rating,
      racecraft: rating,
      restarts: rating,
    },
    kind,
  );
  let speed = shops.speed;
  if (team) {
    let h = 2166136261;
    for (let i = 0; i < team.id.length; i++) h = Math.imul(h ^ team.id.charCodeAt(i), 16777619);
    const specialty = SPECIALTIES[(h >>> 0) % SPECIALTIES.length] ?? 'intermediate';
    const chief = chiefSetup(
      {
        id: `ai-${team.id}`,
        name: '',
        stars: Math.min(5, Math.max(0.5, Math.round(teamRating(team)) / 2)),
        specialty,
        salary: 0,
        age: 50,
      },
      kind,
    );
    speed *= chief.speed * (1 + TEAM_STRENGTH_SPEED * teamStrength(team.name, kind));
  }
  return { car: speed - 1, grip: shops.grip * driver.grip };
}

/**
 * Recent form on the grid (Dec 16, the playtest critic: a rookie started 24th of 24 race after
 * race, even after a 5th and a 3rd): the last `CAREER.formRaces` finishes this season, as stars
 * up to `CAREER.formStars` either way. No races yet, no change.
 */
export function formStars(career: Career): number {
  const results = career.season.results.slice(-CAREER.formRaces);
  const field = seriesOf(career).fieldSize;
  const shares = results
    .map((r) => r.order.indexOf(PLAYER.number))
    .filter((i) => i >= 0)
    .map((i) => 1 - i / Math.max(1, field - 1));
  if (shares.length === 0) return 0;
  const avg = shares.reduce((a, b) => a + b, 0) / shares.length;
  return (avg - 0.5) * 2 * CAREER.formStars;
}

/** The next race on the calendar, ready to run, or null when the season is over. */
export function raceSetup(career: Career): RaceSetup | null {
  const series = seriesOf(career);
  const round = nextRace(series, career.season);
  if (!round) return null;
  const track = seriesTrack(series, round);
  const seed = raceSeed(career, round.round);
  const ratings = boostedRatings(career.driver.ratings, chiefOf(career));
  const ai = seriesDrivers(series).slice(0, series.fieldSize - 1);
  const team = (num: string) => {
    const t = teamOf(series, num);
    return t ? teamRating(t) : 3;
  };
  const shopRating = shopAverage(career.shop.facilities);
  const entries: GridEntry[] = [
    { team: shopRating, stars: trackRating(ratings, track.kind) + formStars(career) },
    ...ai.map((d) => ({ team: team(d.number), stars: d.rating })),
  ];
  const order = startingGrid(entries, seed);
  const aiInOrder = order.filter((i) => i > 0).map((i) => ai[i - 1] ?? PLAYER);
  const gridSpot = order.indexOf(0) + 1;
  const strength = teamStrength(playerTeam(career).name, track.kind);
  const car = combineSetups(
    combineSetups(carSetup(career.shop.facilities), driverSetup(ratings, track.kind)),
    combineSetups(chiefSetup(chiefOf(career), track.kind), {
      ...NEUTRAL_CAR,
      speed: 1 + TEAM_STRENGTH_SPEED * strength,
    }),
  );
  // Legend: tight or loose in place of the slider, for you and for every AI team.
  const tuning = balanceSetup(career);
  const laneSetup = tuning ? undefined : careerLaneSetup(career, track);
  const tuneRng = (k: number) => ((Math.imul(seed ^ 0x7f4a7c15, k + 1) >>> 0) % 100003) / 100003;
  const config: RaceConfig = {
    seed,
    difficulty: career.difficulty,
    fieldSize: ai.length + 1,
    laps: lapsFor(track, career.length),
    track,
    playerSlot: gridSpot - 1,
    aiNumbers: aiInOrder.map((d) => d.number),
    aiTraits: aiTraitsWithCars(
      aiInOrder,
      aiInOrder.map((d) => team(d.number)),
    ).map((t, i) => {
      // Each AI car is built like yours: its team's shops, chief and strength, its driver's rating.
      const d0 = aiInOrder[i];
      const withCar = {
        ...t,
        ...aiCareerCar(teamOf(series, d0?.number ?? ''), d0?.rating ?? 3, track.kind),
      };
      if (!tuning) return withCar;
      const d = aiInOrder[i];
      return { ...withCar, balance: aiBalance(team(d?.number ?? ''), d?.rating ?? 3, tuneRng(i)) };
    }),
    starPar: STAR_PAR,
    starPace: STAR_PACE,
    playerNumber: PLAYER.number,
    car,
    rivals: rivalNumbers(career.fans),
    ...(laneSetup ? { setup: laneSetup } : {}),
    ...(tuning
      ? {
          balance: {
            setting: tuning.view.pick,
            miss: tuning.view.pick - tuning.ideal,
            read: tuning.view.read,
          },
        }
      : {}),
  };
  // No sponsor, no pay: the goals still show what a sponsor would ask.
  const goals = raceGoals(career.sponsor ?? NO_DEAL, gridSpot, config.fieldSize);
  if (!career.sponsor) for (const g of Object.values(goals)) g.bonus = 0;
  return { round, track, config, goal: goals[career.goalPick], goals, gridSpot };
}

/** What a finished race did, for the results and hub screens. */
export interface RaceReport {
  round: number;
  position: number;
  points: number;
  pointsPosition: number;
  prize: number;
  sponsor: number;
  goalMet: boolean;
  /** Paid to the crew chief for this race. */
  salary: number;
  /** The shops' running costs for this race. */
  bills: number;
  fans: number;
  rep: number;
  newRivals: string[];
  /** Top 10s in a row (above 0) or wrecks in a row (below 0) after this race. */
  streak: number;
  /** Of `fans`, what the hot streak added or the wreck run took. */
  streakFans: number;
  /** Ratings whose shown number went up or down. */
  up: RatingKey[];
  down: RatingKey[];
  /** How far each moved rating moved, in shown points. */
  moves: Partial<Record<RatingKey, number>>;
  /** Legend, tight or loose: the setting at the green and the flag, and how the car felt at the end. */
  balance?: { start: number; end: number; feel: number; words: string };
}

/** Fold a finished race into the career. Returns the new career and a report. */
export function finishRace(
  career: Career,
  race: RaceState,
  goal: SponsorGoal,
  /** Rounds the setup was changed under cautions (the chase race's `adjusted`). */
  adjusted = 0,
): { career: Career; report: RaceReport } {
  const series = seriesOf(career);
  const round = nextRace(series, career.season);
  if (!round) throw new Error('the season is over');
  const P = playerCar(race);
  const pos = race.player.out ? race.cars.length : position(race, P);
  const result = raceResult(race);
  const season = addResult(series, career.season, result.order, result.led);
  const st = race.stats;
  const prize = earningsFor(pos, race.cars.length, st.lapsLed, series.pay).total;
  const outcome = { position: pos, out: race.player.out };
  const sponsor = career.sponsor ? sponsorPay(goal, outcome) : 0;
  // The chief's salary is paid up front (on hiring and at each season's start), not race by race.
  const salary = 0;
  const bills = shopBills(career.shop.facilities, series.pay);
  const growth = raceGrowth(race);
  const driver = applyGrowth(career.driver, {
    ...growth,
    gains: chiefGrowth(growth.gains, chiefOf(career)),
  });
  const fan = afterRace(career.fans, race);
  const wreckedNums = st.wrecked.map((id) => race.cars[id]?.num ?? '').filter(Boolean);
  const finishedAt = (num: string) => result.order.indexOf(num) + 1;
  const note = pointsNote(series, season);
  const interview = interviewFor(
    {
      position: pos,
      start: race.config.playerSlot + 1,
      out: race.player.out,
      wrecked: wreckedNums,
      newRivals: fan.newRivals,
      beatRivals: career.fans.rivals.map((r) => r.num).filter((n) => finishedAt(n) > pos),
      streak: fan.state.streak,
      track: race.track.name,
      lapsLed: st.lapsLed,
      laps: race.config.laps,
      wins: career.totals.wins + (pos === 1 ? 1 : 0),
      field: race.cars.length,
      ...(note ? { points: note } : {}),
      ...(career.lastQuote
        ? { quote: { ...career.lastQuote, ago: career.totals.starts + 1 - career.lastQuote.at } }
        : {}),
    },
    (raceSeed(career, round.round) ^ 0x2c1b3c6d) >>> 0,
    career.interviewSeen,
  );
  // Legend: the crew writes down where the setup ended and how it felt, for next time here.
  const tuning = balanceSetup(career);
  const balanceNote = tuning
    ? noteAfter(tuning.view.pick, adjusted, tuning.ideal, tuning.view.weather)
    : null;
  const balanceBook =
    tuning && balanceNote
      ? { ...career.balanceBook, [tuning.view.key]: balanceNote }
      : career.balanceBook;
  const moves = ratingMoves(career.driver.ratings, driver.ratings);
  const up = RATING_KEYS.filter((k) => (moves[k] ?? 0) > 0);
  const down = RATING_KEYS.filter((k) => (moves[k] ?? 0) < 0);
  const next: Career = {
    ...career,
    season,
    driver,
    money: career.money + prize + sponsor - salary - bills,
    fans: fan.state,
    interview,
    ...(interview ? { interviewSeen: noteSeen(career.interviewSeen, interview) } : {}),
    // Last week's headline is old news once the next race runs.
    news: null,
    ...(balanceBook ? { balanceBook } : {}),
    totals: {
      starts: career.totals.starts + 1,
      wins: career.totals.wins + (pos === 1 ? 1 : 0),
      top5: career.totals.top5 + (pos <= 5 ? 1 : 0),
      top10: career.totals.top10 + (pos <= 10 ? 1 : 0),
      lapsLed: career.totals.lapsLed + st.lapsLed,
      passes: career.totals.passes + st.passes,
      earnings: career.totals.earnings + prize + sponsor,
    },
  };
  return {
    career: next,
    report: {
      round: round.round,
      position: pos,
      points: pointsFor(pos, result.led.includes(P.num), season.seriesId),
      pointsPosition: pointsPosition(season, P.num),
      prize,
      sponsor,
      goalMet: goalMet(goal, outcome),
      salary,
      bills,
      fans: fan.fans,
      rep: fan.rep,
      newRivals: fan.newRivals,
      streak: fan.state.streak,
      streakFans: fan.streakFans,
      up,
      down,
      moves,
      ...(balanceNote
        ? {
            balance: {
              start: balanceNote.start,
              end: balanceNote.end,
              feel: balanceNote.feel,
              words: feelWords(balanceNote.feel),
            },
          }
        : {}),
    },
  };
}

/**
 * Answer the post-race interview with answer `index` (null: no comment, no
 * change). Returns the career with the interview cleared and the answer's
 * effects in words, or null when there's nothing to answer.
 */
export function answerInterview(
  career: Career,
  index: number | null,
): { career: Career; answer: InterviewAnswer | null; effects: string } | null {
  const iv = career.interview;
  if (!iv) return null;
  const answer = index === null ? null : (iv.answers[index] ?? null);
  if (!answer)
    return { career: { ...career, interview: null }, answer: null, effects: 'No change' };
  const series = seriesOf(career);
  const deal = career.sponsor;
  // The owner and the sponsor react: a small bonus, or a fine.
  const cash = answerCash(answer, series.pay, deal?.bonus ?? 0, deal?.sponsor.name);
  // Fire back at a rival and they fire back at you, in the news.
  const comeback =
    iv.rival && answer.rival === 'heat'
      ? {
          num: iv.rival,
          text: comebackFor((raceSeed(career, career.season.results.length) ^ 0x51ed27) >>> 0),
        }
      : null;
  const news: Headline = {
    quote: answer.text,
    track: iv.track ?? '',
    pre: !!iv.pre,
    ...(comeback ? { rival: comeback } : {}),
  };
  return {
    career: {
      ...career,
      fans: applyAnswer(career.fans, iv, answer),
      money: Math.max(0, career.money + cash.owner + cash.sponsor),
      interview: null,
      lastQuote: quoteOf(iv, answer, career.totals.starts),
      news,
    },
    answer,
    effects: answerEffects(answer, iv.rival, cash),
  };
}

/** Each rating whose shown number changed, and by how much. */
export function ratingMoves(
  before: DriverCareer['ratings'],
  after: DriverCareer['ratings'],
): Partial<Record<RatingKey, number>> {
  const moves: Partial<Record<RatingKey, number>> = {};
  for (const k of RATING_KEYS) {
    const d = shown(after[k]) - shown(before[k]);
    if (d !== 0) moves[k] = d;
  }
  return moves;
}

/** The team board for next season (empty until every round is run). */
export function careerBoard(career: Career): TeamRow[] {
  const series = seriesOf(career);
  if (!seasonOver(series, career.season)) return [];
  return teamBoard(
    {
      series,
      season: career.season,
      fans: career.fans,
      stars: overall(career.driver.ratings),
    },
    career.contract,
    career.shop.facilities,
    career.seed,
    career.year + 1,
    careerVerdict(career).letGo,
  );
}

/** The teams you can sign with for next season, your own team's re-sign first. */
export function careerOffers(career: Career): TeamRow[] {
  return teamOffers(careerBoard(career));
}

export interface SeasonReport {
  summary: SeasonSummary;
  /** Shops that lost a level to upkeep. */
  dropped: FacilityKey[];
  /** Ratings lost to age or a bad season. */
  down: RatingKey[];
  /** The season against the owner's goal. */
  owner: OwnerVerdict;
  /** What the old team paid back for the shop levels you bought (0 when staying). */
  buyout: number;
  /** The crew chief's salary paid for the new season (0 with the free starter chief). */
  chiefPaid: number;
  /** The chief who left because the new season's salary couldn't be paid, or null. */
  chiefLeft: string | null;
}

/**
 * The off-season once every round is run: record the season, wear the shops,
 * age the driver, count down the sponsor deal and start the next year. `pick`
 * is a row from `careerOffers`: re-sign, or sign with another team (its shop
 * comes with the seat and the signing bonus is paid). Null stays put, which
 * re-signs when the contract is up.
 */
export function closeSeason(
  career: Career,
  pick: TeamRow | null = null,
): { career: Career; report: SeasonReport } {
  const series = seriesOf(career);
  if (!seasonOver(series, career.season)) throw new Error('the season is not over');
  const table = standings(career.season);
  const me = table.find((s) => s.num === PLAYER.number);
  const champ = champion(series, career.season);
  const finishes = career.season.results.map((r) => r.order.indexOf(PLAYER.number) + 1);
  const avg = finishes.reduce((a, b) => a + b, 0) / Math.max(1, finishes.length);
  const summary: SeasonSummary = {
    year: career.year,
    seriesId: career.seriesId,
    position: seasonRank(series, career.season, PLAYER.number),
    points: me?.points ?? 0,
    wins: me?.wins ?? 0,
    champion: champ?.num ?? '',
  };
  const upkeep = seasonUpkeep(career.shop, career.year);
  const driver = ageDriver(career.driver, avg, series.fieldSize);
  const down = RATING_KEYS.filter(
    (k) => shown(driver.ratings[k]) < shown(career.driver.ratings[k]),
  );
  const year = career.year + 1;
  // A deal with seasons left carries over; one that's up ends, and the
  // driver signs a new sponsor before the first race.
  const sponsor =
    career.sponsor && career.sponsor.seasons > 1
      ? { ...career.sponsor, seasons: career.sponsor.seasons - 1 }
      : null;
  const offers = careerOffers(career);
  const resign = offers.find((o) => o.state === 'resign');
  const verdict = careerVerdict(career);
  // Let go: no re-sign, so the first team that wants you if none was picked.
  const sign = pick ?? resign ?? (verdict.letGo ? (offers[0] ?? null) : null);
  if (sign && !offers.some((o) => o.seriesId === sign.seriesId && o.teamId === sign.teamId)) {
    throw new Error('that team made no offer');
  }
  const leaving = sign !== null && sign.state === 'wants';
  const moved =
    leaving && sign.seriesId !== career.seriesId ? seriesById(sign.seriesId) : undefined;
  const key = (seriesId: string, teamId: string) => `${seriesId}/${teamId}`;
  const teamShops = leaving
    ? { ...career.teamShops, [key(career.seriesId, career.contract.teamId)]: upkeep.shop }
    : career.teamShops;
  const shop = leaving
    ? (career.teamShops[key(sign.seriesId, sign.teamId)] ?? newShop(sign.facilities))
    : upkeep.shop;
  const contract: Contract = sign
    ? {
        seriesId: sign.seriesId,
        teamId: sign.teamId,
        teamName: sign.teamName,
        seasons: sign.seasons,
        salary: sign.salary,
      }
    : { ...career.contract, seasons: Math.max(1, career.contract.seasons - 1) };
  const nextSeriesNow = moved ?? series;
  // The silly season: the AI drivers' moves, made now. A rival who changed
  // cars in the series keeps the grudge in the new one.
  const roster = applySilly(career);
  const follow = followNumbers(
    seatsOf(career),
    roster.seats,
    career.seriesId,
    career.fans.rivals.map((r) => r.num),
  );
  const rivals = career.fans.rivals.flatMap((r) => {
    const num = follow.get(r.num);
    return num ? [{ ...r, num }] : [];
  });
  // A new owner starts with a clean slate; the same team remembers a miss. The goal is set
  // from the team's own shop, not the levels you bought.
  const owner: OwnerState = {
    goal: ownerGoal(
      nextSeriesNow.fieldSize,
      teamStars(nextSeriesNow, baseFacilities(nextSeriesNow, contract.teamId) ?? shop.facilities),
    ),
    misses: leaving ? 0 : verdict.misses,
  };
  // Leaving: the old team buys back part of the levels you paid for.
  const buyout = leaving
    ? shopBuyout(upkeep.shop, baseFacilities(series, career.contract.teamId))
    : 0;
  // The chief's next season is paid at its start, at the new series' rate; if the money
  // isn't there, the chief leaves and the free starter chief is back.
  const before = career.money + (sign?.bonus ?? 0) + contract.salary + buyout;
  const hired = career.chief && career.chief.salary > 0 ? career.chief : null;
  const due = hired ? chiefSalaryFor(hired.stars, nextSeriesNow.pay) : 0;
  const keepChief = hired !== null && before >= due;
  const chiefPaid = keepChief ? due : 0;
  const chiefLeft = hired && !keepChief ? hired.name : null;
  return {
    career: {
      ...career,
      year,
      seriesId: moved?.id ?? career.seriesId,
      season: newSeason(moved ?? series, year),
      driver,
      shop,
      // A signing bonus on signing, and the salary at the start of each season of the deal.
      money: before - chiefPaid,
      chief: hired ? (keepChief ? { ...hired, salary: due } : null) : career.chief,
      sponsor,
      // Rivals are car numbers in this series; a new series starts clean.
      fans: { ...career.fans, rivals: moved ? [] : rivals },
      roster,
      history: [...career.history, summary],
      team: contract.teamName,
      // A new team gives you its open seat's number (Nolan: no picking);
      // staying keeps the one the player runs.
      number: leaving
        ? (teamSeat(contract.seriesId, contract.teamId) ?? career.number)
        : career.number,
      contract,
      teamShops,
      hires: 0,
      owner,
    },
    report: {
      summary,
      dropped: upkeep.dropped,
      down,
      owner: verdict,
      buyout,
      chiefPaid,
      chiefLeft,
    },
  };
}
