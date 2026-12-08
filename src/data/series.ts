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
const sched = (races: readonly (readonly [number, string, string, true?])[]): SeasonRace[] =>
  races.map(([weekend, name, trackId, standalone], i) => ({
    round: i + 1,
    weekend,
    name,
    trackId,
    ...(standalone ? { standalone } : {}),
  }));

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
    [1, 'Sand Coast 250', 'bayshore'],
    [2, 'Peach State 200', 'peach-state'],
    [4, 'Valley of the Sun 200', 'red-mesa'],
    [5, 'Blue Ridge 200', 'blue-ridge'],
    [7, 'Palmetto 200', 'palmetto'],
    [8, 'Yellowhammer 250', 'thunder-flats'],
    [9, 'Queen City 200', 'queen-city'],
    [10, 'Music City 200', 'music-city'],
    [11, 'The Handle Dirt Derby', 'the-handle', true],
    [13, 'Crossroads 200', 'crossroads'],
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
  fieldSize: 38,
  drivers: NATIONAL_DRIVERS,
  teams: drawTeams(NATIONAL_DRIVERS, NATIONAL_TEAMS, 8, NATIONAL_MAKES),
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
    [14, 'Sand Coast Summer 250', 'bayshore'],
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
    [14, 'Sand Coast Summer 400', 'bayshore'],
    [15, 'Great Lakes 400', 'harbor-lights'],
    [16, 'Moonshine Hill 300', 'millbrook'],
    [17, 'Granite State 300', 'granite-falls'],
    [18, 'Sunflower 400', 'lone-pine'],
    [19, 'First State 400', 'first-state'],
    [20, 'South Beach Championship 400', 'south-beach'],
  ]),
};
