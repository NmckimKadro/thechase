/**
 * The tracks. All fictional, each a nod to a real stock car track (named in
 * the comments only). Quick race can run any of them; the career visits them
 * all. Geometry is in track units (a car is 13 long); `miles` and `mph` are
 * what the player sees. A `shape` gives the track its own outline and turns
 * (track-shapes.ts); without one it is a stadium oval.
 *
 * Track ids are kept from the first eight tracks (saves and schedules refer
 * to them), so some ids don't match the names any more.
 */
import { createOval, type OvalSpec, type Track } from '../sim';
import {
  americas,
  dOval,
  egg,
  glen,
  oval,
  quadOval,
  rectangle,
  triangle,
  triOval,
} from './track-shapes';

/** Short tracks: tight, slow corners where the brake point is your edge. */
const SHORT = {
  kind: 'short',
  laneWidth: 8,
  lanes: 3,
  corner: 0.92,
  aiCorner: 0.98,
} as const;
/** Intermediates: the middle of everything. */
const MID = { kind: 'intermediate', laneWidth: 9, lanes: 3, corner: 1 } as const;
/**
 * Superspeedways: flat out all the way around (corners never bind), everyone
 * has nearly the same top speed. The draft decides it.
 */
const SUPER = {
  kind: 'superspeedway',
  laneWidth: 9,
  lanes: 4,
  corner: 1.1,
  topSpeed: 1.015,
} as const;

const track = (spec: OvalSpec): Track => createOval(spec);

// Superspeedways

/** Daytona: the season opener on the beach. */
export const SAND_COAST = track({
  ...SUPER,
  id: 'bayshore',
  name: 'Sand Coast International Speedway',
  miles: 2.5,
  lapSeconds: 21.8,
  straight: 420,
  radius: 170,
  banking: 31,
  mph: 196,
  scenery: 'day',
  shape: triOval(420, 170, 70, 600),
});

/** Talladega: the biggest, widest packs. */
export const YELLOWHAMMER = track({
  ...SUPER,
  id: 'thunder-flats',
  name: 'Yellowhammer Superspeedway',
  miles: 2.66,
  lapSeconds: 23.2,
  straight: 450,
  radius: 180,
  banking: 33,
  mph: 198,
  scenery: 'dusk',
  shape: triOval(470, 175, 95, 650),
});

/** Atlanta since its repave: pack racing on a mile and a half, three lanes wide. */
export const PEACH_STATE = track({
  ...SUPER,
  id: 'peach-state',
  groove: ['equal', 'bottom+top', 'bottom+top'],
  name: 'Peach State Motor Speedway',
  lanes: 3,
  miles: 1.54,
  lapSeconds: 12.0,
  straight: 210,
  radius: 100,
  banking: 28,
  mph: 186,
  scenery: 'day',
  shape: quadOval(190, 100, 22, 70, 260),
});

// Intermediates

/** Kansas. The prototype's oval, where the balance targets were set: keep its geometry. */
export const SUNFLOWER = track({
  ...MID,
  id: 'lone-pine',
  groove: 'bottom+top',
  name: 'Sunflower Speedway',
  miles: 1.5,
  lapSeconds: 11.4,
  straight: 200,
  radius: 95,
  banking: 22,
  mph: 172,
  scenery: 'dusk',
});

/** Charlotte: the city's quad-oval and the long night race. */
export const QUEEN_CITY = track({
  ...MID,
  id: 'queen-city',
  groove: ['equal', 'top', 'bottom'],
  name: 'Queen City Motor Speedway',
  miles: 1.5,
  lapSeconds: 11.5,
  straight: 200,
  radius: 95,
  banking: 24,
  mph: 176,
  scenery: 'night',
  shape: quadOval(180, 95, 22, 70, 230),
});

/** Las Vegas: a desert tri-oval under the lights. */
export const NEON_VALLEY = track({
  ...MID,
  id: 'neon-valley',
  groove: 'top',
  name: 'Neon Valley Speedway',
  miles: 1.5,
  lapSeconds: 11.4,
  straight: 200,
  radius: 95,
  banking: 20,
  mph: 174,
  scenery: 'night',
  shape: triOval(190, 95, 30, 300),
});

/**
 * Homestead: progressive banking, steeper toward the wall, so the top lane
 * carries the most speed through the turns. The finale.
 */
export const SOUTH_BEACH = track({
  ...MID,
  id: 'south-beach',
  groove: 'top',
  name: 'South Beach Speedway',
  laneSpread: 1.25,
  miles: 1.5,
  lapSeconds: 12.0,
  straight: 210,
  radius: 100,
  banking: 20,
  mph: 170,
  scenery: 'day',
  shape: oval(220, 100),
});

/** Chicagoland: a D-oval whose frontstretch never quite runs straight. */
export const WINDY_CITY = track({
  ...MID,
  id: 'windy-city',
  groove: 'top',
  name: 'Windy City Speedway',
  miles: 1.5,
  lapSeconds: 11.4,
  straight: 200,
  radius: 95,
  banking: 18,
  mph: 170,
  scenery: 'dusk',
  shape: dOval(200, 95, 45),
});

/** Nashville Superspeedway: flat-ish concrete. */
export const MUSIC_CITY = track({
  ...MID,
  id: 'music-city',
  groove: 'bottom',
  name: 'Music City Raceway',
  straightGroove: 'top',
  miles: 1.33,
  lapSeconds: 10.3,
  straight: 175,
  radius: 85,
  banking: 14,
  mph: 162,
  scenery: 'night',
  surface: 'concrete',
  shape: dOval(170, 85, 40),
});

/** Michigan: two wide, fast miles and four lanes. */
export const GREAT_LAKES = track({
  ...MID,
  id: 'harbor-lights',
  groove: 'bottom+second',
  name: 'Great Lakes International Speedway',
  straightGroove: 'top',
  lanes: 4,
  miles: 2,
  lapSeconds: 14.6,
  straight: 260,
  radius: 120,
  banking: 18,
  mph: 182,
  scenery: 'day',
  shape: dOval(260, 125, 55),
});

/** Phoenix: tight turns 1 and 2, wider 3 and 4, and a dogleg on the back. */
export const VALLEY_OF_THE_SUN = track({
  ...MID,
  id: 'red-mesa',
  groove: ['bottom', 'bottom', 'equal', 'top'],
  name: 'Valley of the Sun Raceway',
  miles: 1,
  lapSeconds: 9.7,
  straight: 170,
  radius: 80,
  banking: 10,
  corner: 0.97,
  mph: 152,
  scenery: 'day',
  shape: egg(150, 62, 82, 0.97, [{ x: -10, y: 105, r: 160 }]),
});

/** Darlington: an egg, each end different, the wall right there. */
export const PALMETTO = track({
  ...MID,
  id: 'palmetto',
  groove: 'top',
  name: 'Palmetto Raceway',
  miles: 1.37,
  lapSeconds: 10.2,
  straight: 180,
  radius: 85,
  banking: 24,
  mph: 166,
  scenery: 'dusk',
  shape: egg(170, 70, 95, 0.88),
});

/** Dover: a steep concrete mile. */
export const FIRST_STATE = track({
  ...MID,
  id: 'first-state',
  groove: 'middle',
  name: 'First State Speedway',
  miles: 1,
  lapSeconds: 8.6,
  straight: 140,
  radius: 75,
  banking: 24,
  mph: 158,
  scenery: 'day',
  surface: 'concrete',
});

/** Pocono: three turns, each its own speed, and long straights. */
export const TRI_PEAKS = track({
  ...MID,
  id: 'tri-peaks',
  groove: ['bottom', 'middle', 'bottom'],
  name: 'Tri-Peaks Raceway',
  straightGroove: 'top',
  lanes: 4,
  miles: 2.5,
  lapSeconds: 17.9,
  straight: 330,
  radius: 140,
  banking: 14,
  corner: 0.94,
  mph: 176,
  scenery: 'day',
  shape: triangle(),
});

/** Indianapolis: four flat 90° turns. Run the wall down the straights and swoop to the bottom. */
export const CROSSROADS = track({
  ...MID,
  id: 'crossroads',
  groove: 'bottom',
  name: 'Crossroads Motor Speedway',
  straightGroove: 'top',
  miles: 2.5,
  lapSeconds: 19.5,
  straight: 360,
  radius: 150,
  banking: 9,
  corner: 0.95,
  mph: 178,
  scenery: 'day',
  shape: rectangle(),
});

// Short tracks

/** Bristol: a concrete bowl, stands all the way around. */
export const STATE_LINE = track({
  ...SHORT,
  id: 'cedar-hollow',
  groove: 'top',
  aiCorner: 1.01,
  name: 'State Line Motor Speedway',
  miles: 0.5,
  lapSeconds: 6.9,
  straight: 110,
  radius: 55,
  banking: 26,
  mph: 124,
  scenery: 'night',
  surface: 'concrete',
});

/** Martinsville: a paperclip. The hardest braking anywhere. */
export const BLUE_RIDGE = track({
  ...SHORT,
  id: 'blue-ridge',
  groove: 'bottom',
  name: 'Blue Ridge Speedway',
  miles: 0.53,
  lapSeconds: 6.2,
  straight: 150,
  radius: 34,
  banking: 12,
  corner: 0.9,
  mph: 104,
  scenery: 'day',
  shape: oval(150, 34),
});

/** North Wilkesboro: old-school, worn-out asphalt. */
export const MOONSHINE_HILL = track({
  ...SHORT,
  id: 'millbrook',
  groove: 'bottom',
  aiCorner: 0.97,
  name: 'Moonshine Hill Speedway',
  miles: 0.63,
  lapSeconds: 6.1,
  straight: 95,
  radius: 50,
  banking: 14,
  mph: 114,
  scenery: 'dusk',
  shape: egg(120, 50, 60, 0.95),
});

/**
 * Nolan's local dirt track: a lopsided egg, turns 1 and 2 wider than 3 and 4, a
 * pond in the infield. Raced at Darlington's size (Nolan's ask), so it runs as
 * an intermediate: at 0.33 miles a weak car was out of tires halfway through.
 */
export const THE_HANDLE = track({
  ...MID,
  id: 'the-handle',
  groove: ['top', 'bottom', 'bottom'],
  name: 'The Handle',
  miles: 1.37,
  lapSeconds: 10.2,
  straight: 180,
  radius: 85,
  banking: 10,
  mph: 142,
  scenery: 'dusk',
  surface: 'dirt',
  shape: egg(95, 64, 44, 0.9),
});

/** New Hampshire: a big, flat short track. Long straights, slow turns. */
export const GRANITE_STATE = track({
  ...SHORT,
  id: 'granite-falls',
  groove: ['bottom', 'middle'],
  name: 'Granite State Speedway',
  straightGroove: 'top',
  miles: 1.06,
  lapSeconds: 8.7,
  straight: 190,
  radius: 52,
  banking: 7,
  corner: 0.88,
  mph: 128,
  scenery: 'day',
  shape: oval(230, 62),
});

/** Every track, the quick race defaults first. */
export const TRACKS: readonly Track[] = [
  STATE_LINE,
  SUNFLOWER,
  SAND_COAST,
  YELLOWHAMMER,
  PEACH_STATE,
  QUEEN_CITY,
  NEON_VALLEY,
  SOUTH_BEACH,
  WINDY_CITY,
  MUSIC_CITY,
  GREAT_LAKES,
  VALLEY_OF_THE_SUN,
  PALMETTO,
  FIRST_STATE,
  TRI_PEAKS,
  CROSSROADS,
  BLUE_RIDGE,
  MOONSHINE_HILL,
  THE_HANDLE,
  GRANITE_STATE,
];

/**
 * Watkins Glen: a road course (Nolan, Dec 11). Right and left turns, flat, heavy
 * braking; only the chase-view race can run it. On the Truck, National and Premier schedules (weekend 14).
 */
export const SENECA_HOLLOW = track({
  ...MID,
  id: 'seneca-hollow',
  name: 'Seneca Hollow',
  miles: 2.45,
  lapSeconds: 48,
  straight: 360,
  radius: 150,
  banking: 0,
  mph: 165,
  scenery: 'day',
  shape: glen(),
  road: true,
});

/**
 * The Circuit of the Americas (Nolan, Dec 16): a road course run
 * counterclockwise, so most of its 20 turns are lefts. A hairpin at the top of
 * the frontstretch, the esses, a hairpin onto the longest straight in the game,
 * the stadium section and a long right-hand carousel. Quick race only for now.
 */
export const HILL_COUNTRY = track({
  ...MID,
  id: 'hill-country',
  name: 'Hill Country',
  miles: 3.41,
  lapSeconds: 66,
  straight: 480,
  radius: 150,
  banking: 0,
  mph: 165,
  scenery: 'day',
  shape: americas(),
  road: true,
});

/** Road courses: in Quick race (and Seneca Hollow on the three higher series' schedules), not in `TRACKS` (the lane race's balance tests). */
export const ROAD_COURSES: readonly Track[] = [SENECA_HOLLOW, HILL_COUNTRY];
export const ALL_TRACKS: readonly Track[] = [...TRACKS, ...ROAD_COURSES];

/** One of each kind: the quick race menu's first three. */
export const QUICK_RACE_TRACKS: readonly Track[] = [STATE_LINE, SUNFLOWER, SAND_COAST];

export const DEFAULT_TRACK_ID = 'lone-pine';

export function trackById(id: string): Track {
  return ALL_TRACKS.find((t) => t.id === id) ?? SUNFLOWER;
}

/**
 * Where each track is: the real town of the venue it's a nod to (Nolan's ask,
 * 2026-12-08), shown under each race on home's schedule strip. Places only,
 * never a real track's name. The Handle is Nolan's local track in Westville.
 */
export const TRACK_TOWNS: Readonly<Record<string, string>> = {
  bayshore: 'Daytona Beach, FL',
  'thunder-flats': 'Talladega, AL',
  'peach-state': 'Atlanta, GA',
  'lone-pine': 'Kansas City, KS',
  'queen-city': 'Charlotte, NC',
  'neon-valley': 'Las Vegas, NV',
  'south-beach': 'Homestead, FL',
  'windy-city': 'Joliet, IL',
  'music-city': 'Nashville, TN',
  'harbor-lights': 'Brooklyn, MI',
  'red-mesa': 'Phoenix, AZ',
  palmetto: 'Darlington, SC',
  'first-state': 'Dover, DE',
  'tri-peaks': 'Long Pond, PA',
  crossroads: 'Indianapolis, IN',
  'cedar-hollow': 'Bristol, TN',
  'blue-ridge': 'Martinsville, VA',
  millbrook: 'North Wilkesboro, NC',
  'granite-falls': 'Loudon, NH',
  'the-handle': 'Westville, IN',
  'seneca-hollow': 'Watkins Glen, NY',
  'hill-country': 'Austin, TX',
};
