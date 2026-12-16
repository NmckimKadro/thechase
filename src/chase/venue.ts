/**
 * How each track looks in the 3D race, so it reads as the place it's a nod to:
 * the time of day, the racing surface, how big the grandstands are and where,
 * what's on the horizon and the landmarks in and around the infield. Pure data
 * (the screen builds it); colors are VENUE3D in palette.ts.
 */
import type { Track } from '../sim/track';

export type Skyline =
  | 'city'
  | 'neon'
  | 'mesas'
  | 'mountains'
  | 'ridges'
  | 'hills'
  | 'pines'
  | 'woods'
  | 'palms'
  | 'fields'
  | 'flat';

export interface Venue {
  time: 'day' | 'dusk' | 'night';
  surface: 'asphalt' | 'concrete' | 'dirt';
  /** Concrete in the turns only, asphalt on the straights (Martinsville). */
  concreteTurns: boolean;
  grass: 'lush' | 'pine' | 'desert';
  /** Grandstand heights: along the frontstretch, the backstretch, round the turns (0: none). */
  stands: { front: number; back: number; turns: number };
  /** Suites along the top of the frontstretch stands. */
  suites: boolean;
  skyline: Skyline;
  /** Light towers round the outside (night and dusk races). */
  lights: boolean;
  /** Landmarks. */
  lake: boolean;
  pond: boolean;
  bricks: boolean;
  pagoda: boolean;
  screen: boolean;
  /** Fans on a hill outside a turn instead of stands (Phoenix). */
  hillside: boolean;
  /** The observation tower over the stadium section (the Circuit of the Americas). */
  tower: boolean;
}

const BASE: Omit<Venue, 'time' | 'surface' | 'stands' | 'skyline'> = {
  concreteTurns: false,
  grass: 'lush',
  suites: false,
  lights: false,
  lake: false,
  pond: false,
  bricks: false,
  pagoda: false,
  screen: false,
  hillside: false,
  tower: false,
};

/** Each track: what sets it apart. Anything left out comes from BASE. */
const PLACES: Record<string, Partial<Venue> & Pick<Venue, 'stands' | 'skyline'>> = {
  // Daytona: towering frontstretch with suites, Lake Lloyd in the infield, palms.
  bayshore: {
    stands: { front: 30, back: 0, turns: 8 },
    suites: true,
    skyline: 'palms',
    lake: true,
  },
  // Talladega: the longest grandstand, Alabama woods.
  'thunder-flats': {
    stands: { front: 26, back: 0, turns: 0 },
    suites: true,
    skyline: 'woods',
    grass: 'pine',
  },
  // Atlanta: the city on the horizon.
  'peach-state': { stands: { front: 22, back: 0, turns: 10 }, skyline: 'city', grass: 'pine' },
  // Kansas: prairie, sunflower fields.
  'lone-pine': { stands: { front: 20, back: 0, turns: 0 }, skyline: 'fields' },
  // Charlotte: under the lights, the city, the giant screen on the backstretch.
  'queen-city': {
    stands: { front: 24, back: 0, turns: 14 },
    suites: true,
    skyline: 'city',
    screen: true,
  },
  // Las Vegas: the Strip glowing past the desert.
  'neon-valley': { stands: { front: 22, back: 0, turns: 0 }, skyline: 'neon', grass: 'desert' },
  // Homestead: palms and the flat Florida sky.
  'south-beach': { stands: { front: 16, back: 0, turns: 0 }, skyline: 'palms' },
  // Chicagoland: the skyline far off over flat land.
  'windy-city': { stands: { front: 18, back: 0, turns: 0 }, skyline: 'city' },
  // Nashville Superspeedway: rolling Tennessee hills, concrete.
  'music-city': { stands: { front: 16, back: 0, turns: 0 }, skyline: 'hills' },
  // Michigan: lakes and the Irish Hills.
  'harbor-lights': { stands: { front: 22, back: 0, turns: 0 }, skyline: 'hills', lake: true },
  // Phoenix: desert mountains, fans on the hill outside turns 1 and 2.
  'red-mesa': {
    stands: { front: 18, back: 0, turns: 0 },
    skyline: 'mesas',
    grass: 'desert',
    hillside: true,
  },
  // Darlington: old stands, Carolina pines.
  palmetto: { stands: { front: 16, back: 12, turns: 0 }, skyline: 'pines', grass: 'pine' },
  // Dover: the steep concrete mile, stands all the way round.
  'first-state': { stands: { front: 22, back: 14, turns: 14 }, skyline: 'woods' },
  // Pocono: the Pocono Mountains.
  'tri-peaks': { stands: { front: 16, back: 0, turns: 0 }, skyline: 'mountains' },
  // Indianapolis: grandstands everywhere, the pagoda, the yard of bricks.
  crossroads: {
    stands: { front: 28, back: 16, turns: 18 },
    suites: true,
    skyline: 'flat',
    bricks: true,
    pagoda: true,
  },
  // Bristol: a concrete coliseum in the Tennessee hills.
  'cedar-hollow': { stands: { front: 34, back: 34, turns: 34 }, suites: true, skyline: 'ridges' },
  // Martinsville: Virginia hills, concrete corners.
  'blue-ridge': {
    stands: { front: 16, back: 12, turns: 10 },
    skyline: 'ridges',
    concreteTurns: true,
  },
  // North Wilkesboro: old wooden stands, the foothills.
  millbrook: { stands: { front: 10, back: 8, turns: 0 }, skyline: 'ridges', grass: 'pine' },
  // The Handle: woods and the infield pond.
  'the-handle': { stands: { front: 8, back: 0, turns: 0 }, skyline: 'woods', pond: true },
  // New Hampshire: pine forest.
  'granite-falls': { stands: { front: 18, back: 10, turns: 0 }, skyline: 'pines' },
  // Watkins Glen: wooded hills.
  'seneca-hollow': { stands: { front: 10, back: 0, turns: 0 }, skyline: 'woods' },
  // The Circuit of the Americas: the main grandstand down the frontstretch, fans
  // on the hill outside turn 1, the red observation tower over the stadium
  // section, Texas hill country round it.
  'hill-country': {
    stands: { front: 12, back: 0, turns: 0 },
    suites: true,
    skyline: 'hills',
    hillside: true,
    tower: true,
  },
};

const KIND: Record<Track['kind'], Pick<Venue, 'stands' | 'skyline'>> = {
  short: { stands: { front: 14, back: 10, turns: 0 }, skyline: 'hills' },
  intermediate: { stands: { front: 18, back: 0, turns: 0 }, skyline: 'pines' },
  superspeedway: { stands: { front: 26, back: 0, turns: 0 }, skyline: 'flat' },
};

export function venueFor(track: Pick<Track, 'id' | 'kind' | 'scenery' | 'surface'>): Venue {
  const place = PLACES[track.id] ?? KIND[track.kind];
  const time = track.scenery;
  return {
    ...BASE,
    lights: time !== 'day',
    ...place,
    time,
    surface: track.surface ?? 'asphalt',
  };
}
