/**
 * The Regional Stock Car Tour (working name): the first career series. An
 * 11-race season on 8 tracks, 24 cars, eight teams. All fictional.
 */
import { CAR_CLASSES, type CarClass } from './car-class';
import { DRIVERS, PLAYER, type Driver } from './roster';
import type { MakeId } from './makes';
import { trackById } from './tracks';
import type { Track } from '../sim';

/** The three team shops, each level 1 to 10 (see GAME_DESIGN.md, Management layer). */
export interface Facilities {
  /** Top speed. */
  engine: number;
  /** Handling (corner speed) and draft. */
  chassis: number;
  /** Contact does less damage. */
  body: number;
}

export interface Team {
  id: string;
  name: string;
  /** The make the team runs (data/makes.ts). */
  make: MakeId;
  facilities: Facilities;
  /** Car numbers of the team's drivers. */
  drivers: readonly string[];
  /**
   * The number the player runs on this team: the real team's car number that
   * no AI driver takes (Nolan, 2026-12-08). Never one of `drivers`.
   */
  seat: string;
  /**
   * The organization this team feeds (Nolan, 2026-12-18): a lower-series team
   * that develops drivers for a bigger one, like a Joe Gibbs feeder in ARCA.
   * The id of the big team (it keeps one id in every series it runs). Teams of
   * one organization favor each other's drivers (`orgOf`, contracts.ts).
   */
  parent?: string;
}

export interface SeasonRace {
  /** Round number, from 1. */
  round: number;
  /**
   * The weekend on the shared calendar, 1 to `WEEKENDS` (calendar.ts). Every
   * series races on the top series' weekends; the lower ones skip some.
   */
  weekend: number;
  name: string;
  trackId: string;
  /**
   * A standalone: this series races somewhere other than the top series that
   * weekend (The Handle's dirt races). Otherwise every series on a weekend
   * shares the track.
   */
  standalone?: true;
}

/**
 * The Chase (NASCAR's 2026 format): after the regular season the top `size` in
 * points race for the title over the last races. Points are reset by seed
 * (`chaseSeed` in season.ts) and the most points at the end wins. No
 * eliminations, and a win doesn't lock anyone in.
 */
export interface ChaseFormat {
  /** Races before the Chase starts. */
  regular: number;
  /** Drivers in the Chase. */
  size: number;
  /** Reset points between seeds from 3rd down to the last (2nd gets 2 steps over 3rd, 1st 5 over 2nd). */
  step: number;
}

export interface Series {
  id: string;
  name: string;
  /** 2 for the regional tour up to 5 for the Premier Series (GAME_DESIGN.md, Career ladder). */
  tier: number;
  carClass: CarClass;
  /** The series' AI drivers; car numbers are unique within a series. */
  drivers: readonly Driver[];
  fieldSize: number;
  teams: readonly Team[];
  schedule: readonly SeasonRace[];
  /** The Chase for the title (the top three series); the regional tour crowns the points leader. */
  chase?: ChaseFormat;
  /** Money in this series against the regional tour: the purse and sponsor deals scale by it. */
  pay: number;
}

const f = (engine: number, chassis: number, body: number): Facilities => ({
  engine,
  chassis,
  body,
});

/** The player's team at the start of a career: a small outfit. */
export const PLAYER_TEAM_ID = 'kettle-creek';

/** A team the player can sign with to start a career: small outfits, each strong at one thing. */
export interface StarterTeam {
  id: string;
  name: string;
  make: MakeId;
  facilities: Facilities;
  /** The player's car number on this team. */
  seat: string;
  /** One line on the New career screen. */
  pitch: string;
}

/**
 * The New career screen's team choice. Every one has 8 shop levels in all, so
 * none is better, just different. Kettle Creek is the default (older saves).
 */
export const STARTER_TEAMS: readonly StarterTeam[] = [
  {
    id: PLAYER_TEAM_ID,
    name: 'Cousin-in-Law Motorsports',
    make: 'crestline',
    facilities: f(3, 3, 2),
    seat: '57', // Brother-In-Law Racing
    pitch: 'A bit of everything',
  },
  {
    id: 'low-gap',
    name: 'Van Halt Motorsports',
    make: 'crestline',
    facilities: f(4, 2, 2),
    seat: '35', // Greg Van Alst
    pitch: 'Strong engine, the rest needs work',
  },
  {
    id: 'cardinal-hill',
    name: 'Kitchen Racing',
    make: 'kaze',
    facilities: f(2, 2, 4),
    seat: '74', // a guess
    pitch: 'Tough cars that shrug off contact',
  },
];

/**
 * The tour's teams (Nolan, 2026-12-18): most are development teams for a big
 * organization, running that organization's make and copying its numbers, so
 * a driver can come up through one camp (`parent`). A few run on their own,
 * like the single-car outfits of the real ARCA field. Ids are kept from the
 * first teams so saves hold; the car numbers are the tour's own drivers.
 */
const TEAMS: readonly Team[] = [
  {
    id: 'kettle-creek',
    name: 'Cousin-in-Law Motorsports',
    make: 'crestline',
    facilities: f(3, 3, 2),
    drivers: [PLAYER.number],
    seat: '57',
  },
  {
    id: 'ashby-motorsports',
    name: 'Venturetti Motorsports',
    make: 'kaze',
    facilities: f(7, 6, 6),
    drivers: ['20', '18', '19'], // Venturini, Joe Gibbs's numbers
    seat: '54',
    parent: 'coach-gibb-racing',
  },
  {
    id: 'northstar-racing',
    name: 'Kimball Racing',
    make: 'pioneer',
    facilities: f(6, 6, 5),
    drivers: ['2', '12', '22'], // Penske's numbers
    seat: '30',
    parent: 'captain-s-racing',
  },
  {
    id: 'redline-works',
    name: 'Rev Up Racing',
    make: 'crestline',
    facilities: f(6, 5, 5),
    drivers: ['24', '48', '17'], // Hendrick's numbers
    seat: '5',
    parent: 'hen-house-motorsports',
  },
  {
    id: 'bayou-speed',
    name: 'Peak Racing Group',
    make: 'crestline',
    facilities: f(5, 5, 5),
    drivers: ['3', '21', '28'], // Pinnacle, Childress's numbers
    seat: '33',
    parent: 'childers-racing',
  },
  {
    id: 'tri-county',
    name: 'Second Row Racing',
    make: 'pioneer',
    facilities: f(4, 4, 3),
    drivers: ['4', '34', '38'], // Front Row's numbers
    seat: '37',
    parent: 'back-row-motorsports',
  },
  {
    id: 'hollis-brothers',
    name: 'Turbo Motorsports',
    make: 'crestline',
    facilities: f(3, 3, 3),
    drivers: ['1', '7', '27'], // Trackhouse's 1
    seat: '97',
    parent: 'pithouse-racing',
  },
  {
    id: 'switchback',
    name: 'Country Clubb Racing',
    make: 'pioneer',
    facilities: f(2, 3, 3),
    drivers: ['6', '86'], // Clubb Racing, RFK's 6
    seat: '60',
    parent: 'rfd-racing',
  },
  {
    id: 'corner-store',
    name: 'Corner Store Racing',
    make: 'kaze',
    facilities: f(3, 2, 3),
    drivers: ['23', '45'], // 23XI's numbers
    seat: '35',
    parent: '27-14-racing',
  },
  {
    id: 'prairie-fire',
    name: 'Slow Track Racing',
    make: 'pioneer',
    facilities: f(3, 3, 2),
    drivers: ['10'], // Fast Track Racing: on its own
    seat: '50',
  },
];

const SCHEDULE: readonly SeasonRace[] = [
  { round: 1, weekend: 1, name: 'Sand Coast 150', trackId: 'bayshore' },
  { round: 2, weekend: 3, name: 'The Handle Dirt 100', trackId: 'the-handle', standalone: true },
  { round: 3, weekend: 4, name: 'Valley of the Sun 150', trackId: 'red-mesa' },
  { round: 4, weekend: 6, name: 'State Line Night Race', trackId: 'cedar-hollow' },
  { round: 5, weekend: 8, name: 'Yellowhammer 200', trackId: 'thunder-flats' },
  { round: 6, weekend: 10, name: 'Music City 150', trackId: 'music-city' },
  { round: 7, weekend: 11, name: 'Windy City 150', trackId: 'windy-city' },
  { round: 8, weekend: 13, name: 'Crossroads 150', trackId: 'crossroads' },
  { round: 9, weekend: 16, name: 'Moonshine Hill 100', trackId: 'millbrook' },
  { round: 10, weekend: 17, name: 'Granite State 125', trackId: 'granite-falls' },
  { round: 11, weekend: 20, name: 'South Beach Championship 150', trackId: 'south-beach' },
];

export const REGIONAL_TOUR: Series = {
  id: 'regional',
  name: 'Regional Stock Car Tour',
  tier: 2,
  carClass: CAR_CLASSES.stock,
  drivers: DRIVERS,
  fieldSize: 24,
  teams: TEAMS,
  schedule: SCHEDULE,
  pay: 1,
};

/** The AI drivers in a series, in team order. */
export function seriesDrivers(series: Series): Driver[] {
  const out: Driver[] = [];
  for (const team of series.teams) {
    for (const num of team.drivers) {
      if (num === PLAYER.number) continue;
      const d = series.drivers.find((x) => x.number === num);
      if (d) out.push(d);
    }
  }
  return out;
}

/** The team a car number drives for. */
export function teamOf(series: Series, num: string): Team | undefined {
  return series.teams.find((t) => t.drivers.includes(num));
}

/**
 * The organization a team belongs to: its parent's id for a development team,
 * else its own id (a team keeps one id in every series it runs).
 */
export function orgOf(team: Pick<Team, 'id' | 'parent'>): string {
  return team.parent ?? team.id;
}

/** A team by id in any series of `ladder`, for its name. */
export function orgName(ladder: readonly Series[], org: string): string | null {
  for (let i = ladder.length - 1; i >= 0; i--) {
    const t = ladder[i]?.teams.find((x) => x.id === org);
    if (t) return t.name;
  }
  return null;
}

/** Team rating: the average shop level, 1 to 10. */
export function teamRating(team: Team): number {
  return shopAverage(team.facilities);
}

/** The average of a team's three shops. */
export function shopAverage(f: Facilities): number {
  return (f.engine + f.chassis + f.body) / 3;
}

export function raceTrack(race: SeasonRace): Track {
  return trackById(race.trackId);
}
