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
import { americas, egg, eggLegs, glen, legs, oval, threeTurns } from './track-shapes';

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
  // 3,800 ft frontstretch round the tri-oval, 3,000 ft backstretch, 1,000 ft turns.
  shape: legs([
    { s: 660, a: 44, r: 3300 },
    { s: 660, a: 158, r: 1000 },
    { s: 3000, a: 158, r: 1000 },
  ]),
  banks: { turns: [31, 31], straight: 3, dogleg: 18 },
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
  // 4,300 ft frontstretch with a long, shallow tri-oval, 4,000 ft back; the line is past the tri-oval, toward turn 1.
  shape: legs([
    { s: 1150, a: 36, r: 3300 },
    { s: 1150, a: 162, r: 1030 },
    { s: 4000, a: 162, r: 1030 },
  ]),
  banks: { turns: [33, 33], straight: 2, dogleg: 16.5 },
  startAt: 0.68,
  width: 1.06,
});

/** Atlanta since its repave: pack racing on a mile and a half, three lanes wide. */
export const PEACH_STATE = track({
  ...SUPER,
  id: 'peach-state',
  groove: 'bottom+top',
  name: 'Peach State Motor Speedway',
  lanes: 3,
  miles: 1.54,
  lapSeconds: 12.0,
  straight: 210,
  radius: 100,
  banking: 28,
  mph: 186,
  scenery: 'day',
  // A quad-oval: 2,332 ft frontstretch with a dogleg either side of the line, 1,800 ft back.
  shape: legs([
    { s: 260, a: 20, r: 2200 },
    { s: 260, a: 20, r: 2200 },
    { s: 260, a: 160, r: 716 },
    { s: 1800, a: 160, r: 716 },
  ]),
  banks: { turns: [28, 28], straight: 5, dogleg: 5 },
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
  // The 3D race runs the real tri-oval: 2,685 ft frontstretch, 2,207 ft back, 17-20° turns.
  chaseShape: legs([
    { s: 820, a: 30, r: 2000 },
    { s: 820, a: 165, r: 560 },
    { s: 2207, a: 165, r: 560 },
  ]),
  banks: { turns: [20, 20], straight: 5, dogleg: 10 },
});

/** Charlotte: the city's quad-oval and the long night race. */
export const QUEEN_CITY = track({
  ...MID,
  id: 'queen-city',
  groove: ['top', 'bottom'],
  name: 'Queen City Motor Speedway',
  miles: 1.5,
  lapSeconds: 11.5,
  straight: 200,
  radius: 95,
  banking: 24,
  mph: 176,
  scenery: 'night',
  // Quad-oval: 1,980 ft frontstretch, 1,500 ft back, 24° turns.
  shape: legs([
    { s: 180, a: 16, r: 2600 },
    { s: 180, a: 16, r: 2600 },
    { s: 180, a: 164, r: 790 },
    { s: 1500, a: 164, r: 790 },
  ]),
  banks: { turns: [24, 24], straight: 5, dogleg: 5 },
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
  // Tri-oval: 2,275 ft frontstretch, 1,572 ft back, 20° turns, 9° tri-oval.
  shape: legs([
    { s: 300, a: 40, r: 2400 },
    { s: 300, a: 160, r: 730 },
    { s: 1572, a: 160, r: 730 },
  ]),
  banks: { turns: [20, 20], straight: 9, dogleg: 9 },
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
  // 1,760 ft straights, 700 ft turns banked 18° at the bottom to 20° at the wall.
  shape: oval(1760, 700),
  banks: { turns: [20, 20], straight: 3 },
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
  // A D: the 2,400 ft frontstretch is one long curve; 1,700 ft back, 18° turns.
  shape: legs([
    { s: 70, a: 50, r: 2600 },
    { s: 70, a: 155, r: 706 },
    { s: 1700, a: 155, r: 706 },
  ]),
  banks: { turns: [18, 18], straight: 5, dogleg: 11 },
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
  // Concrete, 2,300 ft straights, tight 14° turns and a gentle tri-oval.
  shape: legs([
    { s: 840, a: 22, r: 1600 },
    { s: 840, a: 169, r: 420 },
    { s: 2300, a: 169, r: 420 },
  ]),
  banks: { turns: [14, 14], straight: 6, dogleg: 9 },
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
  // A wide D: 3,600 ft frontstretch, 2,242 ft back, 18° turns, 73 ft across.
  shape: legs([
    { s: 750, a: 40, r: 3000 },
    { s: 750, a: 160, r: 845 },
    { s: 2242, a: 160, r: 845 },
  ]),
  banks: { turns: [18, 18], straight: 5, dogleg: 12 },
  width: 1.12,
});

/** Phoenix: tight turns 1 and 2, wider 3 and 4, and a dogleg on the back. */
export const VALLEY_OF_THE_SUN = track({
  ...MID,
  id: 'red-mesa',
  groove: ['top', 'bottom'],
  name: 'Valley of the Sun Raceway',
  miles: 1,
  lapSeconds: 9.7,
  straight: 170,
  radius: 80,
  banking: 10,
  corner: 0.97,
  mph: 152,
  scenery: 'day',
  // The line is on the backstretch since 2018, just out of turn 2: then the dogleg, the wider
  // turns 3 and 4 (11°), the 1,179 ft frontstretch and the tight turns 1 and 2 (9°).
  shape: legs([
    { s: 150, a: 30, r: 1300 },
    { s: 720, a: 166, r: 480 },
    { s: 1179, a: 164, r: 410 },
  ]),
  banks: { turns: [11, 9], straight: 3, dogleg: 10 },
  startAt: 0.08,
});

/** Darlington: an egg, each end different, the wall right there. */
export const PALMETTO = track({
  ...MID,
  id: 'palmetto',
  groove: 'top',
  name: 'Palmetto Raceway',
  miles: 1.366,
  lapSeconds: 10.2,
  straight: 180,
  radius: 85,
  banking: 24,
  mph: 166,
  scenery: 'dusk',
  // An egg: turns 1 and 2 wide and 25°, turns 3 and 4 (by the pond) tighter, narrower and 23°.
  shape: eggLegs(1229, 840, 670),
  banks: { turns: [25, 23], straight: 3 },
  width: 0.94,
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
  // 1,076 ft straights, long 24° turns.
  shape: oval(1076, 498),
  banks: { turns: [24, 24], straight: 9 },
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
  // 3,740 ft frontstretch, 3,055 ft Long Pond straight, 1,780 ft short chute; turn 1 14°, the Tunnel Turn 8°, turn 3 6°.
  shape: threeTurns([3740, 3055, 1780], [750, 675, 800]),
  banks: { turns: [14, 8, 6], straight: 2 },
  width: 1.04,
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
  // 3,300 ft straights, 660 ft short chutes, four quarter-mile turns at 9°.
  shape: legs([
    { s: 3300, a: 90, r: 840 },
    { s: 660, a: 90, r: 840 },
    { s: 3300, a: 90, r: 840 },
    { s: 660, a: 90, r: 840 },
  ]),
  banks: { turns: [9, 9, 9, 9], straight: 0 },
});

// Short tracks

/** Bristol: a concrete bowl, stands all the way around. */
export const STATE_LINE = track({
  ...SHORT,
  id: 'cedar-hollow',
  groove: 'top',
  aiCorner: 1.01,
  name: 'State Line Motor Speedway',
  miles: 0.53,
  lapSeconds: 6.9,
  straight: 110,
  radius: 55,
  banking: 26,
  mph: 124,
  scenery: 'night',
  surface: 'concrete',
  // 650 ft straights, 24-28° turns: a bowl.
  shape: oval(650, 241),
  banks: { turns: [28, 28], straight: 7 },
});

/** Martinsville: a paperclip. The hardest braking anywhere. */
export const BLUE_RIDGE = track({
  ...SHORT,
  id: 'blue-ridge',
  groove: 'bottom',
  name: 'Blue Ridge Speedway',
  miles: 0.526,
  lapSeconds: 6.2,
  straight: 150,
  radius: 34,
  banking: 12,
  corner: 0.9,
  mph: 104,
  scenery: 'day',
  // 800 ft straights, 12° turns: a paperclip.
  shape: oval(800, 187),
  banks: { turns: [12, 12], straight: 0 },
});

/** North Wilkesboro: old-school, worn-out asphalt. */
export const MOONSHINE_HILL = track({
  ...SHORT,
  id: 'millbrook',
  groove: 'bottom',
  aiCorner: 0.97,
  name: 'Moonshine Hill Speedway',
  miles: 0.625,
  lapSeconds: 6.1,
  straight: 95,
  radius: 50,
  banking: 14,
  mph: 114,
  scenery: 'dusk',
  // 1,000 ft straights, 14° turns, 3 and 4 a little wider than 1 and 2.
  shape: eggLegs(1000, 200, 214),
  banks: { turns: [14, 14], straight: 3 },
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
  // 1,500 ft straights, flat turns banked 2° low to 7° high.
  shape: oval(1500, 411),
  banks: { turns: [7, 7], straight: 1 },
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
 * counterclockwise, so most of its turns are lefts. The climb to the hairpin
 * at turn 1, the esses, a hairpin onto the longest straight in the game, the
 * stadium section and the long right-hand carousel; traced from the real
 * circuit (Dec 16: "really fix COTA"). Quick race only for now.
 */
export const HILL_COUNTRY = track({
  ...MID,
  id: 'hill-country',
  name: 'Hill Country',
  miles: 3.41,
  lapSeconds: 73,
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
