/**
 * The ladder above the regional tour: the Truck, National and Premier series
 * (working names). Each has its own car class, field size, schedule, teams and
 * drivers. Every name is made up (hard rule 1).
 *
 * The drivers are drawn once from fixed name and sponsor pools with a fixed
 * seed per series, so they're the same on every device and every build until
 * the pools change. The regional tour keeps its hand-made roster in `tour.ts`.
 */
import { createRng, nextFloat, type DriverStyle, type Rng } from '../sim';
import { CAR_CLASSES } from './car-class';
import { DRIVERS, PLAYER, type Driver, type Sponsor, type SponsorMark } from './roster';
import type { MakeId } from './makes';
import { NATIONAL_PAINT, PREMIER_PAINT, TRUCK_PAINT } from './paint';
import type { Facilities, SeasonRace, Series, Team } from './tour';

// ---------------------------------------------------------------------------
// Name and sponsor pools. Surnames are picked to be uncommon in racing.

export const FIRST_NAMES = [
  'Abel',
  'Ada',
  'Amos',
  'Arlo',
  'Beau',
  'Bryce',
  'Callie',
  'Cash',
  'Clint',
  'Corey',
  'Darby',
  'Delia',
  'Drew',
  'Eli',
  'Emmett',
  'Flynn',
  'Gage',
  'Grady',
  'Hank',
  'Harper',
  'Hollis',
  'Ike',
  'Ivy',
  'Jace',
  'Jolene',
  'Junie',
  'Kase',
  'Keely',
  'Lane',
  'Lark',
  'Lonnie',
  'Mabel',
  'Macon',
  'Marlo',
  'Nash',
  'Nell',
  'Otis',
  'Paxton',
  'Quinn',
  'Raylan',
  'Reba',
  'Rory',
  'Sadie',
  'Shane',
  'Sully',
  'Tate',
  'Tess',
  'Toby',
  'Trace',
  'Tucker',
  'Vance',
  'Vera',
  'Wes',
  'Willa',
  'Wyatt',
  'Zane',
  'Zeke',
  'Birdie',
  'Rowan',
];

export const LAST_NAMES = [
  'Abernath',
  'Aldine',
  'Bascomb',
  'Beckwith',
  'Birdsong',
  'Blevins',
  'Brightwater',
  'Calloway',
  'Carraway',
  'Cheatham',
  'Coldiron',
  'Crowder',
  'Dabney',
  'Dillahunt',
  'Dorsey',
  'Eckles',
  'Embry',
  'Fairley',
  'Fenwick',
  'Fontaine',
  'Gaddis',
  'Garroway',
  'Gentry',
  'Goforth',
  'Greenlee',
  'Halloway',
  'Hargrove',
  'Hatfield',
  'Holcomb',
  'Hux',
  'Isbell',
  'Jernigan',
  'Keener',
  'Kimbrough',
  'Kincaid',
  'Lacewell',
  'Langford',
  'Ledbetter',
  'Linwood',
  'Mabry',
  'Mayhew',
  'McAlister',
  'Merriweather',
  'Mosley',
  'Nance',
  'Oakes',
  'Ogletree',
  'Overstreet',
  'Pankey',
  'Partlow',
  'Peebles',
  'Pettigrew',
  'Poole',
  'Raburn',
  'Ransom',
  'Redwine',
  'Rountree',
  'Sayle',
  'Scarbrough',
  'Shackel',
  'Sizemore',
  'Spurlock',
  'Stallworth',
  'Starling',
  'Stoneking',
  'Swofford',
  'Tankersley',
  'Thibodeau',
  'Truelove',
  'Umphrey',
  'Vandiver',
  'Varnado',
  'Wakefield',
  'Waldrop',
  'Whitlock',
  'Wilburn',
  'Winfrey',
  'Woodall',
  'Yancey',
  'Zellner',
];

const BRAND = [
  'Anvil',
  'Backroad',
  'Bayline',
  'Bellweather',
  'Big Sky',
  'Blackwater',
  'Bluebonnet',
  'Boxcar',
  'Buckshot',
  'Canyon',
  'Catfish',
  'Cinder',
  'Cloverleaf',
  'Copperhead',
  'Cottonwood',
  'Crossroads',
  'Dogwood',
  'Dust Devil',
  'Firefly',
  'Flatbed',
  'Foxhole',
  'Frontier',
  'Gravel Road',
  'Hightop',
  'Honeycomb',
  'Ironclad',
  'Jackrabbit',
  'Juniper',
  'Lakeside',
  'Lantern',
  'Lone Star',
  'Magnolia',
  'Mesa',
  'Mile Marker',
  'Moonshine Hollow',
  'Nightjar',
  'Old Mill',
  'Overland',
  'Paddlewheel',
  'Pinecone',
  'Porchlight',
  'Quarry',
  'Rattler',
  'Redbud',
  'Ridgeline',
  'Riverbend',
  'Sagebrush',
  'Sawmill',
  'Silverline',
  'Sky Harbor',
  'Smokehouse',
  'Starlight',
  'Steelhead',
  'Sundown',
  'Switchyard',
  'Thistle',
  'Timberline',
  'Topsoil',
  'Trailhead',
  'Tumbleweed',
  'Twin Pines',
  'Two Rivers',
  'Valley',
  'Wagon Wheel',
  'Whippoorwill',
  'Wildcat',
  'Windmill',
  'Yellowjacket',
];

const TRADE = [
  'Auto Parts',
  'Bank',
  'Barbecue',
  'Batteries',
  'Boots',
  'Brakes',
  'Builders',
  'Coffee',
  'Cola',
  'Credit Union',
  'Diesel',
  'Equipment',
  'Farm Supply',
  'Freight',
  'Furniture',
  'Grills',
  'Hardware',
  'Insurance',
  'Jerky',
  'Lubricants',
  'Lumber',
  'Motor Oil',
  'Paint',
  'Pet Food',
  'Pizza',
  'Plumbing',
  'Propane',
  'Roofing',
  'RV Sales',
  'Salsa',
  'Seed Co.',
  'Snacks',
  'Spark Plugs',
  'Sports Drink',
  'Tires',
  'Tools',
  'Towing',
  'Trailers',
  'Trucking',
  'Water',
  'Welding',
  'Wireless',
];

/** Body and bumper colors that read well at a glance. Data, not UI tokens. */
const PAINT: readonly [string, string][] = [
  ['#1f6feb', '#f1f0ea'],
  ['#f2c230', '#1d2024'],
  ['#2bb673', '#f1f0ea'],
  ['#7b4dd6', '#ffd23f'],
  ['#e8762a', '#1d2024'],
  ['#14a3a3', '#f1f0ea'],
  ['#c0392b', '#f1f0ea'],
  ['#f1f0ea', '#1f6feb'],
  ['#2a2d31', '#ffd23f'],
  ['#d94f8a', '#f1f0ea'],
  ['#7fd3ff', '#1d2024'],
  ['#5a7d2a', '#f2c230'],
  ['#8b5a2b', '#f1f0ea'],
  ['#f1f0ea', '#c0392b'],
  ['#1b3a6b', '#e8762a'],
  ['#ffd23f', '#7b4dd6'],
  ['#3d3f45', '#5fd47a'],
  ['#a8324a', '#f2c230'],
  ['#0f7b6c', '#ffd23f'],
  ['#f1f0ea', '#2bb673'],
];

const MARKS: readonly SponsorMark[] = [
  'stripe',
  'chevron',
  'dot',
  'diamond',
  'split',
  'ring',
  'bars',
];

const STYLES: readonly DriverStyle[] = [
  'clean',
  'clean',
  'clean',
  'aggressive',
  'aggressive',
  'blocker',
];

function pick<T>(rng: Rng, list: readonly T[]): T {
  const v = list[Math.floor(nextFloat(rng) * list.length)];
  if (v === undefined) throw new Error('empty pool');
  return v;
}

/** Everyone in the ladder so names and sponsors aren't repeated across series. */
const takenNames = new Set<string>(DRIVERS.map((d) => `${d.first} ${d.last}`));
const takenSponsors = new Set<string>(DRIVERS.map((d) => d.sponsor.name));

function drawDrivers(seed: number, count: number, minStars: number, maxStars: number): Driver[] {
  const rng = createRng(seed);
  const numbers = new Set<string>([PLAYER.number]);
  const out: Driver[] = [];
  for (let i = 0; i < count; i++) {
    let first = pick(rng, FIRST_NAMES);
    let last = pick(rng, LAST_NAMES);
    while (takenNames.has(`${first} ${last}`) || out.some((d) => d.last === last)) {
      first = pick(rng, FIRST_NAMES);
      last = pick(rng, LAST_NAMES);
    }
    takenNames.add(`${first} ${last}`);
    let name = `${pick(rng, BRAND)} ${pick(rng, TRADE)}`;
    while (takenSponsors.has(name)) name = `${pick(rng, BRAND)} ${pick(rng, TRADE)}`;
    takenSponsors.add(name);
    const draw = () => String(1 + Math.floor(nextFloat(rng) * 99));
    let number = draw();
    while (numbers.has(number)) number = draw();
    numbers.add(number);
    const [primary, secondary] = pick(rng, PAINT);
    const sponsor: Sponsor = { name, primary, secondary, mark: pick(rng, MARKS) };
    // Ratings spread from the series' best down to its weakest, in half stars.
    const t = count > 1 ? i / (count - 1) : 0;
    const jitter = (nextFloat(rng) - 0.5) * 0.8;
    const raw = maxStars - (maxStars - minStars) * t + jitter;
    const rating = Math.min(5, Math.max(0.5, Math.round(raw * 2) / 2));
    const style = rating <= minStars + 0.5 && nextFloat(rng) < 0.5 ? 'rookie' : pick(rng, STYLES);
    out.push({ first, last, number, rating, style, sponsor });
  }
  return out.sort((a, b) => b.rating - a.rating);
}

/**
 * A team in a series: its name (a wink at a real team, never the real name),
 * its make, the car numbers its drivers run and the number the player runs
 * on joining. Best team first.
 *
 * Nolan (2026-12-08): each team runs its real team's make (Crestline for
 * Chevy, Pioneer for Ford, Kaze for Toyota, Dash for Ram) and its real car
 * numbers. Where the real team has one more car than the game needs, that
 * number is the player's seat; otherwise the seat is a number the real team
 * ran before or a free one. The real team is in each comment. 88 is the
 * player's id in the sim, so only the player's seat can be 88.
 */
interface TeamPlan {
  name: string;
  make: MakeId;
  numbers: readonly string[];
  seat: string;
  /** The team's id when it was renamed: saves keep the old name's id. */
  id?: string;
  /** The organization it develops drivers for (`Team.parent`). */
  parent?: string;
}

const plan = (
  name: string,
  make: MakeId,
  numbers: string,
  seat: string,
  id?: string,
  parent?: string,
): TeamPlan => ({
  name,
  make,
  numbers: numbers.split(' '),
  seat,
  ...(id ? { id } : {}),
  ...(parent ? { parent } : {}),
});

const TRUCK_PLAN: readonly TeamPlan[] = [
  plan('LokiSport Racing', 'pioneer', '13 98 99 66', '88'), // ThorSport
  plan('Trident Garage', 'kaze', '1 5 11 17', '15', undefined, 'coach-gibb-racing'), // TRICON
  plan('Bush League Motorsports', 'crestline', '7 71 77', '70', undefined, 'steeple-motorsports'), // Spire (was Kyle Busch Motorsports)
  plan('Nephew Motorsports', 'crestline', '4 42 44 45', '41'), // Niece
  plan('Mac Hill Racing', 'crestline', '18 19 91', '81'), // McAnally-Hilgemann
  plan('Cowlick Racing', 'dash', '10 12 14 25', '16'), // Kaulig's Ram trucks
  plan('Holstein Friesian Racing', 'kaze', '52 62', '61'), // Halmar Friesen
  plan('Rackety Racing', 'crestline', '26 27', '28'), // Rackley W.A.R.
  plan('Resume Brothers Racing', 'pioneer', '2 22 33', '3'), // Team Reaume
  plan('CR8 Motorsports', 'crestline', '9 97', '8'), // CR7
  plan('Back Row Motorsports', 'pioneer', '34 38', '36'), // Front Row
];

const NATIONAL_PLAN: readonly TeamPlan[] = [
  plan('Senior Motorsports', 'crestline', '1 7 8 9', '88', undefined, 'hen-house-motorsports'), // JR Motorsports
  plan('Average Joe Racing', 'kaze', '19 20 54', '18', 'coach-gibb-racing'), // Joe Gibbs
  plan('Cowlick Racing', 'crestline', '10 11 16', '13'), // Kaulig
  plan('Grandchild Racing', 'crestline', '21 3', '33', 'childers-racing'), // Richard Childress
  plan('Hen House Motorsports', 'crestline', '17', '46'), // Hendrick
  plan('Scavenger Hunt Racing', 'kaze', '24 26', '34'), // Sam Hunt
  plan('Big Engine Racing', 'crestline', '48', '47'), // Big Machine
  plan('Hoss Factory Racing', 'pioneer', '41', '98'), // Haas Factory Team
  plan('Their Motorsports', 'crestline', '2 5', '50'), // Our Motorsports (runs 02 and 5)
  plan('Beta Prime Racing', 'crestline', '4 44 45', '43'), // Alpha Prime
  plan('SS Yellowlight Racing', 'crestline', '14', '70'), // SS GreenLight (runs 07 and 14)
  plan('Norseman Motorsports', 'crestline', '99', '96'), // Viking
  plan('DMV Racing', 'crestline', '91 92 36', '90'), // DGM
  plan('RSVP Racing', 'pioneer', '28 39', '38'), // RSS
  plan('PM Racing', 'pioneer', '25', '15'), // AM Racing
  plan('Jordan River Racing', 'crestline', '31 32', '23'), // Jordan Anderson
  plan('Barrel-Cope Racing', 'crestline', '30', '40'), // Barrett-Cope
  plan("Old's Motorsports", 'crestline', '42', '12'), // Young's
  plan('Clemency Racing', 'crestline', '51', '52'), // Jeremy Clements
  plan('Gas Can Racing', 'pioneer', '35 53', '55'), // Joey Gase Motorsports
];

const PREMIER_PLAN: readonly TeamPlan[] = [
  plan("Captain's Racing", 'pioneer', '2 12 22', '29'), // Penske
  plan('Hen House Motorsports', 'crestline', '5 9 24', '48'), // Hendrick
  plan('Average Joe Racing', 'kaze', '11 19 20 54', '18', 'coach-gibb-racing'), // Joe Gibbs
  plan('7/11 Racing', 'kaze', '23 35 45', '67', '27-14-racing'), // 23XI
  plan('Pithouse Racing', 'crestline', '1 97 99', '88'), // Trackhouse
  plan('Grandchild Racing', 'crestline', '3 8 33', '31', 'childers-racing'), // Richard Childress
  plan('RFD Racing', 'pioneer', '6 17 60', '26'), // RFK
  plan('Heirloom Motor Club', 'kaze', '42 43 84', '44'), // Legacy Motor Club
  plan('Timber Brothers Racing', 'pioneer', '21', '25'), // Wood Brothers
  plan('Back Row Motorsports', 'pioneer', '4 34 38', '36'), // Front Row
  plan('Steeple Motorsports', 'crestline', '7 71 77', '70'), // Spire
  plan('Cowlick Racing', 'crestline', '10 16', '13'), // Kaulig
  plan('Hoss Factory Racing', 'pioneer', '41', '14'), // Haas Factory Team
  plan('Kayak Motorsports', 'crestline', '47', '37'), // Hyak
  plan('Drive Fast Motorsports', 'crestline', '78', '79'), // Live Fast
  plan('Tire Wear Racing', 'pioneer', '51 15', '52'), // Rick Ware
];

/** The numbers drivers ran before they took their team's real numbers (old saves). */
export const OLD_NUMBERS: Record<string, Record<string, string>> = {};

/**
 * Seats the drivers on the teams, best drivers on the best teams, and gives
 * each driver the team's number for that seat. Facility levels run from `top`
 * for the first team down to `top - 4`.
 */
function staff(
  seriesId: string,
  drawn: readonly Driver[],
  plans: readonly TeamPlan[],
  top: number,
  paint: Readonly<Record<string, Sponsor>> = {},
): { drivers: Driver[]; teams: Team[] } {
  const seats = plans.reduce((n, p) => n + p.numbers.length, 0);
  if (seats !== drawn.length) {
    throw new Error(`${seriesId}: ${seats} team seats for ${drawn.length} drivers`);
  }
  const drivers: Driver[] = [];
  const teams: Team[] = [];
  const old: Record<string, string> = {};
  const count = plans.length;
  plans.forEach((p, i) => {
    const level = Math.max(1, Math.round(top - (4 * i) / Math.max(1, count - 1)));
    const fac: Facilities = {
      engine: level,
      chassis: Math.max(1, level - (i % 2)),
      body: Math.max(1, level - ((i + 1) % 2)),
    };
    for (const num of p.numbers) {
      const d = drawn[drivers.length];
      if (!d) break;
      old[d.number] = num;
      drivers.push({ ...d, number: num, sponsor: paint[num] ?? d.sponsor });
    }
    teams.push({
      id:
        p.id ??
        p.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      name: p.name,
      make: p.make,
      facilities: fac,
      drivers: p.numbers,
      seat: p.seat,
      ...(p.parent ? { parent: p.parent } : {}),
    });
  });
  OLD_NUMBERS[seriesId] = old;
  return { drivers, teams };
}

/** A schedule from weekends, names and tracks; rounds count up from 1. */
const sched = (races: readonly (readonly [number, string, string, true?])[]): SeasonRace[] =>
  races.map(([weekend, name, trackId, standalone], i) => ({
    round: i + 1,
    weekend,
    name,
    trackId,
    ...(standalone ? { standalone } : {}),
  }));

const TRUCK = staff('truck', drawDrivers(0x7a11, 33, 2, 4), TRUCK_PLAN, 7, TRUCK_PAINT);
const NATIONAL = staff(
  'national',
  drawDrivers(0x9e57, 37, 2.5, 4.5),
  NATIONAL_PLAN,
  8,
  NATIONAL_PAINT,
);
const PREMIER = staff('premier', drawDrivers(0xc0de, 39, 3, 5), PREMIER_PLAN, 10, PREMIER_PAINT);

export const TRUCK_SERIES: Series = {
  id: 'truck',
  name: 'Truck Series',
  tier: 3,
  pay: 1.6,
  carClass: CAR_CLASSES.truck,
  // The Chase: 10 regular-season races, then the top 10 race the last 4 for the title.
  chase: { regular: 10, size: 10, step: 2 },
  fieldSize: 34,
  drivers: TRUCK.drivers,
  teams: TRUCK.teams,
  schedule: sched([
    [1, 'Sand Coast 250', 'bayshore'],
    [2, 'Peach State 200', 'peach-state'],
    [4, 'Valley of the Sun 200', 'red-mesa'],
    [5, 'Blue Ridge 200', 'blue-ridge'],
    [7, 'Palmetto 200', 'palmetto'],
    [8, 'Yellowhammer 250', 'thunder-flats'],
    [9, 'Queen City 200', 'queen-city'],
    [10, 'Music City 200', 'music-city'],
    [11, 'The Handle Dirt Derby', 'the-handle', true],
    [14, 'Seneca Hollow 150', 'seneca-hollow'],
    [16, 'Moonshine Hill 150', 'millbrook'],
    [17, 'Granite State 175', 'granite-falls'],
    [18, 'Sunflower 200', 'lone-pine'],
    [20, 'South Beach Truck Finale', 'south-beach'],
  ]),
};

export const NATIONAL_SERIES: Series = {
  id: 'national',
  name: 'National Series',
  tier: 4,
  pay: 2.4,
  carClass: CAR_CLASSES.national,
  // The Chase: 12 regular-season races, then the top 10 race the last 5 for the title.
  chase: { regular: 12, size: 10, step: 3 },
  fieldSize: 38,
  drivers: NATIONAL.drivers,
  teams: NATIONAL.teams,
  schedule: sched([
    [1, 'Sand Coast 300', 'bayshore'],
    [2, 'Peach State 250', 'peach-state'],
    [3, 'Neon Valley 300', 'neon-valley'],
    [4, 'Valley of the Sun 250', 'red-mesa'],
    [6, 'State Line 300', 'cedar-hollow'],
    [7, 'Palmetto 250', 'palmetto'],
    [8, 'Yellowhammer 300', 'thunder-flats'],
    [9, 'Queen City 300', 'queen-city'],
    [10, 'Music City 300', 'music-city'],
    [11, 'Windy City 300', 'windy-city'],
    [12, 'Tri-Peaks 250', 'tri-peaks'],
    [14, 'Seneca Hollow 200', 'seneca-hollow'],
    [15, 'Great Lakes 250', 'harbor-lights'],
    [16, 'Moonshine Hill 200', 'millbrook'],
    [18, 'Sunflower 300', 'lone-pine'],
    [19, 'First State 200', 'first-state'],
    [20, 'South Beach National Finale', 'south-beach'],
  ]),
};

export const PREMIER_SERIES: Series = {
  id: 'premier',
  name: 'Premier Series',
  tier: 5,
  pay: 4,
  carClass: CAR_CLASSES.premier,
  // The Chase: 14 regular-season races, then the top 16 race the last 6 for the title.
  chase: { regular: 14, size: 16, step: 3 },
  fieldSize: 40,
  drivers: PREMIER.drivers,
  teams: PREMIER.teams,
  schedule: sched([
    [1, 'Sand Coast 500', 'bayshore'],
    [2, 'Peach State 400', 'peach-state'],
    [3, 'Neon Valley 400', 'neon-valley'],
    [4, 'Valley of the Sun 300', 'red-mesa'],
    [5, 'Blue Ridge 400', 'blue-ridge'],
    [6, 'State Line 500', 'cedar-hollow'],
    [7, 'Palmetto 400', 'palmetto'],
    [8, 'Yellowhammer 500', 'thunder-flats'],
    [9, 'Queen City 600', 'queen-city'],
    [10, 'Music City 400', 'music-city'],
    [11, 'Windy City 400', 'windy-city'],
    [12, 'Tri-Peaks 400', 'tri-peaks'],
    [13, 'Crossroads 400', 'crossroads'],
    [14, 'Seneca Hollow 350', 'seneca-hollow'],
    [15, 'Great Lakes 400', 'harbor-lights'],
    [16, 'Moonshine Hill 300', 'millbrook'],
    [17, 'Granite State 300', 'granite-falls'],
    [18, 'Sunflower 400', 'lone-pine'],
    [19, 'First State 400', 'first-state'],
    [20, 'South Beach Championship 400', 'south-beach'],
  ]),
};
