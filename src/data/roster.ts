import type { DriverStyle } from '../sim';
import type { CarClass } from './car-class';
import { DEFAULT_NUMBER } from './car-number';
import type { LogoIcon } from './logos';

/**
 * The field: fictional drivers and sponsors. Every name here is made up
 * (hard rule 1: no real drivers, teams or sponsors). The career phases grow
 * this into full series rosters; for now one list fills fields of up to 40.
 */

/** Simple invented sponsor marks, drawn as flat shapes on the rear bumper. */
export type SponsorMark = 'stripe' | 'chevron' | 'dot' | 'diamond' | 'split' | 'ring' | 'bars';

/** How a sponsor lays its second color over the car. */
export type PaintPattern = 'stripe' | 'twin' | 'roof' | 'plain';

export interface Sponsor {
  name: string;
  /** Main body color. */
  primary: string;
  /** Bumper band and mark color. */
  secondary: string;
  mark: SponsorMark;
  /** Number and mark color (the body color when unset). */
  accent?: string;
  /** How the second color is laid over the body (a center stripe when unset). */
  pattern?: PaintPattern;
  /** The logo's icon; picked from the name when unset (`logoIcon`). */
  logo?: LogoIcon;
}

export interface Driver {
  first: string;
  last: string;
  number: string;
  sponsor: Sponsor;
  /** Star rating, 0.5 to 5 in half steps. Sets the car's pace. */
  rating: number;
  /** How they race: see DriverStyle in the sim. */
  style: DriverStyle;
  /**
   * Who they are, in a career that has had a silly season (career/silly-season.ts):
   * the person's key (`series|number` of the seat they started in, so their
   * bio and knack follow them to a new car), age and seasons in this series.
   * Unset on the data's own drivers: the key is their series and number.
   */
  key?: string;
  age?: number;
  seasons?: number;
}

const s = (name: string, primary: string, secondary: string, mark: SponsorMark): Sponsor => ({
  name,
  primary,
  secondary,
  mark,
});

/** The sponsor a career starts with, and the quick race car before a career. */
export const HOUSE_SPONSOR: Sponsor = {
  name: 'Night Owl Coffee',
  primary: '#cf2a22',
  secondary: '#f1f0ea',
  mark: 'chevron',
  pattern: 'stripe',
  logo: 'moon',
};

/** The player's car before a sponsor is signed: plain white with a dark stripe. */
export const NO_SPONSOR: Sponsor = {
  name: 'No sponsor yet',
  primary: '#f1f0ea',
  secondary: '#1d2024',
  mark: 'dot',
  pattern: 'stripe',
  logo: 'wrench',
};

/**
 * Stars mean the same in every series (Nolan, Dec 7): most regional tour
 * drivers are 1.5 to 2.5 stars, Truck 2.5 to 3.5, National 3 to 4 and Premier
 * 3.5 to 4.5, with the front of the Premier field at 4 to 5. An AI driver
 * with this many stars runs at neutral pace; every race with a roster sets it.
 */
export const STAR_PAR = 2.4;
/**
 * Pace per star for roster drivers: twice the drawn-traits value, since the
 * tour's field spans half as many stars as it used to and the field's spread
 * should stay the same. Higher series, a star or two up, are faster.
 */
export const STAR_PACE = 0.012;

/** The player's car. The signed sponsor paints it (`setPlayerCar`). */
export const PLAYER: Driver = {
  first: 'You',
  last: 'You',
  number: '88',
  rating: 2.5,
  style: 'clean',
  sponsor: HOUSE_SPONSOR,
};

/** AI drivers in grid order. The first nine keep the prototype's numbers and colors. */
/**
 * Old regional car numbers to new: drivers on tour teams took their real
 * team's numbers (save version 7), and a few others moved out of the way.
 */
export const OLD_REGIONAL_NUMBERS: Readonly<Record<string, string>> = {
  '3': '20',
  '9': '25',
  '14': '55',
  '24': '2',
  '33': '4',
  '42': '6',
  '11': '28',
  '48': '18',
  '6': '82',
  '2': '68',
  '5': '69',
  '51': '10',
  '54': '11',
  '41': '86',
  '43': '3',
  '20': '24',
  '4': '14',
  '28': '48',
  '10': '9',
};

export const DRIVERS: readonly Driver[] = [
  {
    first: 'Cole',
    last: 'Ashby',
    number: '20',
    rating: 3,
    style: 'clean',
    sponsor: s('Bluecap Oil', '#1f6feb', '#f1f0ea', 'stripe'),
  },
  {
    first: 'Rhett',
    last: 'Brannock',
    number: '2',
    rating: 3,
    style: 'aggressive',
    sponsor: s('Goldleaf Feed', '#f2c230', '#1d2024', 'bars'),
  },
  {
    first: 'Dani',
    last: 'Castellano',
    number: '25',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Fernway Seed', '#2bb673', '#f1f0ea', 'diamond'),
  },
  {
    first: 'Wade',
    last: 'Delacroix',
    number: '28',
    rating: 3,
    style: 'blocker',
    sponsor: s('Violet Hill Mattress', '#7a3cff', '#ffd23f', 'dot'),
  },
  {
    first: 'Tess',
    last: 'Esterly',
    number: '18',
    rating: 2.5,
    style: 'rookie',
    sponsor: s('Ember Grills', '#ff8a00', '#1d2024', 'split'),
  },
  {
    first: 'Bo',
    last: 'Farrow',
    number: '68',
    rating: 2.5,
    style: 'aggressive',
    sponsor: s('Whitecrest Dairy', '#e9e9e4', '#1f6feb', 'ring'),
  },
  {
    first: 'Luke',
    last: 'Galloway',
    number: '69',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Tidewater Marine', '#00a6c8', '#f1f0ea', 'chevron'),
  },
  {
    first: 'June',
    last: 'Hadley',
    number: '17',
    rating: 3,
    style: 'blocker',
    sponsor: s('Copperline Wire', '#c07a2c', '#1d2024', 'stripe'),
  },
  {
    first: 'Max',
    last: 'Ingram',
    number: '21',
    rating: 2,
    style: 'rookie',
    sponsor: s('Pinkerton Candy', '#ff4fa3', '#f1f0ea', 'dot'),
  },
  {
    first: 'Ray',
    last: 'Jessup',
    number: '7',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Ironbark Tools', '#3d4a3a', '#f2c230', 'bars'),
  },
  {
    first: 'Ada',
    last: 'Kincaid',
    number: '55',
    rating: 2.5,
    style: 'blocker',
    sponsor: s('Northfork Rail', '#8a1c2b', '#f1f0ea', 'split'),
  },
  {
    first: 'Gus',
    last: 'Lowrey',
    number: '4',
    rating: 2,
    style: 'rookie',
    sponsor: s('Sandhill Glass', '#d9c59a', '#7a4b1c', 'diamond'),
  },
  {
    first: 'Nell',
    last: 'Mabry',
    number: '6',
    rating: 3,
    style: 'aggressive',
    sponsor: s('Lakeshore Bank', '#0f3d7a', '#7fd3ff', 'ring'),
  },
  {
    first: 'Otis',
    last: 'Nettles',
    number: '82',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Redtail Roofing', '#b8322b', '#1d2024', 'chevron'),
  },
  {
    first: 'Pia',
    last: 'Oakes',
    number: '19',
    rating: 2,
    style: 'aggressive',
    sponsor: s('Mintleaf Gum', '#7ee0b5', '#1d2024', 'stripe'),
  },
  {
    first: 'Hank',
    last: 'Quarles',
    number: '27',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Stonegate Lumber', '#6b5a45', '#f2c230', 'bars'),
  },
  {
    first: 'Ivy',
    last: 'Rourke',
    number: '31',
    rating: 2.5,
    style: 'blocker',
    sponsor: s('Sunfield Juice', '#ffb000', '#2bb673', 'dot'),
  },
  {
    first: 'Dex',
    last: 'Sandoval',
    number: '38',
    rating: 2,
    style: 'rookie',
    sponsor: s('Cobalt Freight', '#2d4fd6', '#ff8a00', 'split'),
  },
  {
    first: 'Mae',
    last: 'Tolliver',
    number: '86',
    rating: 3,
    style: 'aggressive',
    sponsor: s('Prairie Hardware', '#4c7a2f', '#f1f0ea', 'diamond'),
  },
  {
    first: 'Abe',
    last: 'Underhill',
    number: '3',
    rating: 2,
    style: 'clean',
    sponsor: s('Blackwater Coffee', '#1d2024', '#e8332a', 'chevron'),
  },
  {
    first: 'Lou',
    last: 'Vance',
    number: '47',
    rating: 2.5,
    style: 'rookie',
    sponsor: s('Silverpine Tile', '#a3a7ad', '#0f3d7a', 'ring'),
  },
  {
    first: 'Kit',
    last: 'Whitfield',
    number: '10',
    rating: 2.5,
    style: 'blocker',
    sponsor: s('Harvest Moon Pies', '#f08a5d', '#3b3d70', 'dot'),
  },
  {
    first: 'Zed',
    last: 'Ziegler',
    number: '11',
    rating: 1.5,
    style: 'rookie',
    sponsor: s('Voltline Batteries', '#d4f03c', '#1d2024', 'bars'),
  },
  {
    first: 'Sam',
    last: 'Archer',
    number: '1',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Crestview Windows', '#5ec2e8', '#1d2024', 'stripe'),
  },
  {
    first: 'Jo',
    last: 'Boone',
    number: '14',
    rating: 3,
    style: 'clean',
    sponsor: s('Hollow Creek Jerky', '#7a3b1c', '#f2c230', 'split'),
  },
  {
    first: 'Ty',
    last: 'Crowder',
    number: '8',
    rating: 2,
    style: 'aggressive',
    sponsor: s('Granite State Paint', '#5a6270', '#ffd23f', 'diamond'),
  },
  {
    first: 'Cy',
    last: 'Dunlap',
    number: '9',
    rating: 2.5,
    style: 'blocker',
    sponsor: s('Riverbend Pharmacy', '#2bb6a3', '#f1f0ea', 'ring'),
  },
  {
    first: 'Em',
    last: 'Eads',
    number: '12',
    rating: 2.5,
    style: 'aggressive',
    sponsor: s('Firefly Fireworks', '#ff5a4f', '#ffd23f', 'chevron'),
  },
  {
    first: 'Al',
    last: 'Fennell',
    number: '15',
    rating: 2,
    style: 'rookie',
    sponsor: s('Bayou Hot Sauce', '#9b1d1d', '#ff8a00', 'dot'),
  },
  {
    first: 'Vi',
    last: 'Greer',
    number: '16',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Lavender Lane Soap', '#b99cff', '#1d2024', 'stripe'),
  },
  {
    first: 'Ned',
    last: 'Holloway',
    number: '24',
    rating: 2,
    style: 'blocker',
    sponsor: s('Orchard Cider', '#6fbf3a', '#8a1c2b', 'bars'),
  },
  {
    first: 'Fay',
    last: 'Ivey',
    number: '22',
    rating: 3,
    style: 'clean',
    sponsor: s('Polar Ice Co', '#e6f4ff', '#2d4fd6', 'split'),
  },
  {
    first: 'Rex',
    last: 'Judd',
    number: '23',
    rating: 2.5,
    style: 'aggressive',
    sponsor: s('Rustbelt Steel', '#8c4a2f', '#d9d9d2', 'diamond'),
  },
  {
    first: 'Bea',
    last: 'Kessler',
    number: '26',
    rating: 1.5,
    style: 'rookie',
    sponsor: s('Canyon Ridge Water', '#3a8fb7', '#f2c230', 'ring'),
  },
  {
    first: 'Lem',
    last: 'Larkin',
    number: '48',
    rating: 2.5,
    style: 'blocker',
    sponsor: s('Thunderhead Tents', '#3b3d70', '#ff8a00', 'chevron'),
  },
  {
    first: 'Opal',
    last: 'Merritt',
    number: '29',
    rating: 2,
    style: 'clean',
    sponsor: s('Clover Farm Eggs', '#f1f0ea', '#2bb673', 'dot'),
  },
  {
    first: 'Huck',
    last: 'Nash',
    number: '32',
    rating: 2.5,
    style: 'aggressive',
    sponsor: s('Gravel Road Boots', '#a0703f', '#1d2024', 'stripe'),
  },
  {
    first: 'Rue',
    last: 'Ogden',
    number: '34',
    rating: 2,
    style: 'rookie',
    sponsor: s('Neon Arcade', '#ff2fd0', '#00e5ff', 'bars'),
  },
  {
    first: 'Wes',
    last: 'Pike',
    number: '36',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Old Mill Flour', '#efe3c4', '#8a1c2b', 'split'),
  },
  {
    first: 'Cal',
    last: 'Ramsey',
    number: '39',
    rating: 2,
    style: 'blocker',
    sponsor: s('Highline Antennas', '#3f4bff', '#f1f0ea', 'diamond'),
  },
  {
    first: 'Dot',
    last: 'Strickland',
    number: '44',
    rating: 2.5,
    style: 'clean',
    sponsor: s('Peach State Preserves', '#ffab76', '#4c7a2f', 'ring'),
  },
  {
    first: 'Jay',
    last: 'Tatum',
    number: '45',
    rating: 2,
    style: 'rookie',
    sponsor: s('Hammerhead Tools', '#2a2d31', '#5fd47a', 'chevron'),
  },
];

/** The drivers for a field of `size` cars, the player included. */
export function fieldFor(size: number): Driver[] {
  return DRIVERS.slice(0, Math.max(0, size - 1));
}

/**
 * The drivers on track now. Car numbers are unique within a series but not
 * across the ladder, so the game sets this when a race in another series
 * starts; the renderer, the board and the hub read names and colors from it.
 */
let active: readonly Driver[] = DRIVERS;
/** The body the cars on track run: the series' car class (quick races use the stock car). */
let body: CarClass['id'] = 'stock';

export function setActiveRoster(
  drivers: readonly Driver[],
  carBody: CarClass['id'] = 'stock',
): void {
  active = drivers;
  body = carBody;
}

/** The body the active series races: stock car, pickup, National or Premier car. */
export function activeBody(): CarClass['id'] {
  return body;
}

/** Look up a driver in the active roster by car number. */
export function driverByNumber(num: string): Driver | undefined {
  if (num === PLAYER.number) return PLAYER;
  return active.find((d) => d.number === num);
}

/** The number the player runs. */
let chosen = DEFAULT_NUMBER;
/**
 * In a career, the number the teammate whose number the player took runs
 * instead (the team's seat number), or null.
 */
let swap: string | null = null;

/**
 * Puts the player in the sponsor's paint with their number. In a career the
 * player picks one of the team's numbers on signing (Nolan, 2026-12-08); if a
 * teammate runs it, `seat` is the number that teammate shows instead.
 */
export function setPlayerCar(sponsor: Sponsor, number: string, seat: string | null = null): void {
  PLAYER.sponsor = sponsor;
  chosen = number;
  swap = seat && seat !== number ? seat : null;
}

/** Car numbers other drivers run in the active roster. */
export function takenNumbers(): Set<string> {
  return new Set(active.map((d) => d.number));
}

/**
 * The number to show for a car in the active series. The player's car keeps
 * `PLAYER.number` as its id in the sim and the career and shows the player's
 * number. In a career, the teammate whose number the player took shows the
 * team's seat number. Elsewhere (quick races) a picked number another driver
 * runs falls back to 88.
 */
export function carNumber(num: string): string {
  const taken = active.some((d) => d.number === chosen);
  if (num === PLAYER.number) return taken && !swap ? PLAYER.number : chosen;
  if (swap && num === chosen) return swap;
  return num;
}
