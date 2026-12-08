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
import type { Facilities, SeasonRace, Series, Team } from './tour';

// ---------------------------------------------------------------------------
// Name and sponsor pools. Surnames are picked to be uncommon in racing.

const FIRST = [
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

const LAST = [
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
    let first = pick(rng, FIRST);
    let last = pick(rng, LAST);
    while (takenNames.has(`${first} ${last}`) || out.some((d) => d.last === last)) {
      first = pick(rng, FIRST);
      last = pick(rng, LAST);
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
 * Team names, best team first. Each is a wink at a real team in the series
 * it's modeled on (Trucks, O'Reilly, Cup), never the real name.
 */
const TRUCK_TEAMS = [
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
];

/**
 * Each team runs the make its real team does (Nolan, 2026-12-08): Crestline
 * for Chevy, Pioneer for Ford, Kaze for Toyota, Dash for Ram. Same order as
 * the names.
 */
const TRUCK_MAKES: readonly MakeId[] = [
  'pioneer', // ThorSport
  'kaze', // TRICON
  'crestline', // Spire (was Kyle Busch Motorsports)
  'crestline', // Niece
  'crestline', // McAnally-Hilgemann
  'kaze', // Halmar Friesen
  'kaze', // Hattori
  'crestline', // Rackley W.A.R.
  'pioneer', // Reaume Brothers
  'crestline', // CR7
  'dash', // Ram's factory trucks have no parody name yet: this team runs Dash
];

const NATIONAL_TEAMS = [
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
];

const NATIONAL_MAKES: readonly MakeId[] = [
  'crestline', // JR Motorsports
  'crestline', // Kaulig
  'kaze', // Sam Hunt
  'crestline', // Big Machine
  'pioneer', // Haas Factory Team
  'crestline', // Our Motorsports
  'crestline', // Alpha Prime
  'crestline', // SS GreenLight
  'crestline', // Viking
  'crestline', // DGM
  'pioneer', // RSS
  'crestline', // Young's
  'pioneer', // Joey Gase Motorsports
];

const PREMIER_TEAMS = [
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
];

const PREMIER_MAKES: readonly MakeId[] = [
  'pioneer', // Penske
  'crestline', // Hendrick
  'kaze', // Joe Gibbs
  'kaze', // 23XI
  'crestline', // Trackhouse
  'crestline', // Richard Childress
  'pioneer', // RFK
  'kaze', // Legacy Motor Club
  'pioneer', // Wood Brothers
  'pioneer', // Front Row
  'crestline', // Spire
  'crestline', // Live Fast
  'pioneer', // Rick Ware
];

/**
 * Teams of up to three cars, best drivers on the best teams. Facility levels
 * run from `top` for the first team down to `top - 4`. `makes[i]` is team i's
 * make (the real team's make, Nolan's ask).
 */
function drawTeams(
  drivers: readonly Driver[],
  names: readonly string[],
  top: number,
  makes: readonly MakeId[],
): Team[] {
  const teams: Team[] = [];
  const perTeam = 3;
  const count = Math.ceil(drivers.length / perTeam);
  for (let i = 0; i < count; i++) {
    const level = Math.max(1, Math.round(top - (4 * i) / Math.max(1, count - 1)));
    const fac: Facilities = {
      engine: level,
      chassis: Math.max(1, level - (i % 2)),
      body: Math.max(1, level - 1),
      fanZone: Math.max(1, level - ((i + 1) % 2)),
    };
    teams.push({
      id: `${names[i] ?? `team-${i}`}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      name: names[i] ?? `Team ${i + 1}`,
      make: makes[i] ?? 'crestline',
      facilities: fac,
      drivers: drivers.slice(i * perTeam, (i + 1) * perTeam).map((d) => d.number),
    });
  }
  return teams;
}

/** A schedule from weekends, names and tracks; rounds count up from 1. */
const sched = (races: readonly [number, string, string][]): SeasonRace[] =>
  races.map(([weekend, name, trackId], i) => ({ round: i + 1, weekend, name, trackId }));

const TRUCK_DRIVERS = drawDrivers(0x7a11, 33, 2, 4);
const NATIONAL_DRIVERS = drawDrivers(0x9e57, 37, 2.5, 4.5);
const PREMIER_DRIVERS = drawDrivers(0xc0de, 39, 3, 5);

export const TRUCK_SERIES: Series = {
  id: 'truck',
  name: 'Truck Series',
  tier: 3,
  pay: 1.6,
  carClass: CAR_CLASSES.truck,
  fieldSize: 34,
  drivers: TRUCK_DRIVERS,
  teams: drawTeams(TRUCK_DRIVERS, TRUCK_TEAMS, 7, TRUCK_MAKES),
  schedule: sched([
    [1, 'Bayshore 250', 'bayshore'],
    [2, 'Red Mesa 200', 'red-mesa'],
    [4, 'Lone Pine 200', 'lone-pine'],
    [5, 'Cedar Hollow 150', 'cedar-hollow'],
    [7, 'Harbor Lights 200', 'harbor-lights'],
    [8, 'Red Mesa Summer 200', 'red-mesa'],
    [9, 'Thunder Flats 200', 'thunder-flats'],
    [10, 'Cedar Hollow Night 150', 'cedar-hollow'],
    [12, 'Bayshore Summer 250', 'bayshore'],
    [14, 'Granite Falls 150', 'granite-falls'],
    [15, 'Millbrook Night 150', 'millbrook'],
    [17, 'Red Mesa Fall 200', 'red-mesa'],
    [18, 'Cedar Hollow Fall 150', 'cedar-hollow'],
    [20, 'Lone Pine Truck Finale', 'lone-pine'],
  ]),
};

export const NATIONAL_SERIES: Series = {
  id: 'national',
  name: 'National Series',
  tier: 4,
  pay: 2.4,
  carClass: CAR_CLASSES.national,
  fieldSize: 38,
  drivers: NATIONAL_DRIVERS,
  teams: drawTeams(NATIONAL_DRIVERS, NATIONAL_TEAMS, 8, NATIONAL_MAKES),
  schedule: sched([
    [1, 'Bayshore 300', 'bayshore'],
    [2, 'Red Mesa 250', 'red-mesa'],
    [4, 'Lone Pine 300', 'lone-pine'],
    [5, 'Cedar Hollow 250', 'cedar-hollow'],
    [6, 'Granite Falls 250', 'granite-falls'],
    [7, 'Harbor Lights 300', 'harbor-lights'],
    [8, 'Red Mesa Summer 250', 'red-mesa'],
    [9, 'Thunder Flats 300', 'thunder-flats'],
    [10, 'Cedar Hollow Night 250', 'cedar-hollow'],
    [12, 'Bayshore Summer 300', 'bayshore'],
    [13, 'Thunder Flats Fall 300', 'thunder-flats'],
    [14, 'Granite Falls Fall 250', 'granite-falls'],
    [15, 'Millbrook 200', 'millbrook'],
    [17, 'Red Mesa Fall 250', 'red-mesa'],
    [18, 'Cedar Hollow Fall 250', 'cedar-hollow'],
    [19, 'Bayshore Fall 300', 'bayshore'],
    [20, 'Lone Pine National Finale', 'lone-pine'],
  ]),
};

export const PREMIER_SERIES: Series = {
  id: 'premier',
  name: 'Premier Series',
  tier: 5,
  pay: 4,
  carClass: CAR_CLASSES.premier,
  // 14 regular-season races, then rounds of 12 (3 races), 8 (2) and a final 4.
  playoffs: {
    regular: 14,
    bonusPerWin: 5,
    rounds: [
      { size: 12, races: 3 },
      { size: 8, races: 2 },
      { size: 4, races: 1 },
    ],
  },
  fieldSize: 40,
  drivers: PREMIER_DRIVERS,
  teams: drawTeams(PREMIER_DRIVERS, PREMIER_TEAMS, 10, PREMIER_MAKES),
  schedule: sched([
    [1, 'Bayshore 500', 'bayshore'],
    [2, 'Red Mesa 400', 'red-mesa'],
    [3, 'Millbrook 300', 'millbrook'],
    [4, 'Lone Pine 400', 'lone-pine'],
    [5, 'Cedar Hollow 500', 'cedar-hollow'],
    [6, 'Granite Falls 400', 'granite-falls'],
    [7, 'Harbor Lights 400', 'harbor-lights'],
    [8, 'Red Mesa Summer 400', 'red-mesa'],
    [9, 'Thunder Flats 500', 'thunder-flats'],
    [10, 'Cedar Hollow Night 500', 'cedar-hollow'],
    [11, 'Harbor Lights Summer 400', 'harbor-lights'],
    [12, 'Bayshore Summer 400', 'bayshore'],
    [13, 'Thunder Flats Fall 500', 'thunder-flats'],
    [14, 'Granite Falls Night 400', 'granite-falls'],
    [15, 'Millbrook Fall 300', 'millbrook'],
    [16, 'Lone Pine 600', 'lone-pine'],
    [17, 'Red Mesa Fall 400', 'red-mesa'],
    [18, 'Cedar Hollow Fall 500', 'cedar-hollow'],
    [19, 'Bayshore Fall 500', 'bayshore'],
    [20, 'Lone Pine Premier Finale', 'lone-pine'],
  ]),
};
