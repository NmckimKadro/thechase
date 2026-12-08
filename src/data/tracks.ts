/**
 * The tracks. All fictional. Quick race offers one of each kind; the career visits them all.
 * Geometry is in track units (a car is 13 long); `miles` and `mph` are what the
 * player sees.
 */
import { createOval, type Track } from '../sim';
import { MOCK_TRACKS } from './mock-tracks';

export const CEDAR_HOLLOW: Track = createOval({
  id: 'cedar-hollow',
  name: 'Cedar Hollow Speedway',
  kind: 'short',
  miles: 0.5,
  lapSeconds: 6.9,
  straight: 110,
  radius: 55,
  laneWidth: 8,
  lanes: 3,
  banking: 26,
  // Tight, slow corners: brake hard. The AI is a little slower through them, so the brake point is where you pass.
  corner: 0.92,
  tireWear: 1.3,
  aiCorner: 0.98,
  mph: 124,
  scenery: 'night',
});

export const LONE_PINE: Track = createOval({
  id: 'lone-pine',
  name: 'Lone Pine Motor Speedway',
  kind: 'intermediate',
  miles: 1.5,
  lapSeconds: 11.4,
  // The prototype's oval: the balance targets were set here.
  straight: 200,
  radius: 95,
  laneWidth: 9,
  lanes: 3,
  banking: 22,
  corner: 1,
  tireWear: 1,
  mph: 172,
  scenery: 'dusk',
});

export const BAYSHORE: Track = createOval({
  id: 'bayshore',
  name: 'Bayshore International Speedway',
  kind: 'superspeedway',
  miles: 2.5,
  lapSeconds: 21.9,
  straight: 420,
  radius: 170,
  laneWidth: 9,
  lanes: 4,
  banking: 31,
  // Flat out all the way around (corners never bind) and everyone has nearly the same top speed: the draft decides it.
  corner: 1.1,
  topSpeed: 1.015,
  tireWear: 0.2,
  mph: 196,
  scenery: 'day',
});

// The regional tour's other stops (Phase 3). Each reuses its kind's tuning
// with its own size, banking and scenery.

export const MILLBROOK: Track = createOval({
  id: 'millbrook',
  name: 'Millbrook Fairgrounds',
  kind: 'short',
  miles: 0.4,
  lapSeconds: 6,
  straight: 95,
  radius: 50,
  laneWidth: 8,
  lanes: 3,
  banking: 12,
  corner: 0.92,
  tireWear: 1.3,
  aiCorner: 0.98,
  mph: 112,
  scenery: 'day',
});

export const GRANITE_FALLS: Track = createOval({
  id: 'granite-falls',
  name: 'Granite Falls Speedway',
  kind: 'short',
  miles: 0.6,
  lapSeconds: 7.6,
  straight: 130,
  radius: 60,
  laneWidth: 8,
  lanes: 3,
  banking: 20,
  corner: 0.92,
  tireWear: 1.3,
  aiCorner: 0.98,
  mph: 130,
  scenery: 'dusk',
});

export const RED_MESA: Track = createOval({
  id: 'red-mesa',
  name: 'Red Mesa Raceway',
  kind: 'intermediate',
  miles: 1,
  lapSeconds: 9.5,
  straight: 170,
  radius: 80,
  laneWidth: 9,
  lanes: 3,
  banking: 18,
  corner: 1,
  tireWear: 1,
  mph: 158,
  scenery: 'day',
});

export const HARBOR_LIGHTS: Track = createOval({
  id: 'harbor-lights',
  name: 'Harbor Lights Speedway',
  kind: 'intermediate',
  miles: 2,
  lapSeconds: 14.7,
  straight: 260,
  radius: 120,
  laneWidth: 9,
  lanes: 4,
  banking: 24,
  corner: 1,
  tireWear: 1,
  mph: 182,
  scenery: 'night',
});

export const THUNDER_FLATS: Track = createOval({
  id: 'thunder-flats',
  name: 'Thunder Flats Superspeedway',
  kind: 'superspeedway',
  miles: 2.66,
  lapSeconds: 22.8,
  straight: 450,
  radius: 180,
  laneWidth: 9,
  lanes: 4,
  banking: 33,
  corner: 1.1,
  topSpeed: 1.015,
  tireWear: 0.2,
  mph: 198,
  scenery: 'dusk',
});

/** Every track, quick race ones first. */
export const TRACKS: readonly Track[] = [
  CEDAR_HOLLOW,
  LONE_PINE,
  BAYSHORE,
  MILLBROOK,
  GRANITE_FALLS,
  RED_MESA,
  HARBOR_LIGHTS,
  THUNDER_FLATS,
  ...MOCK_TRACKS,
];

/** One of each kind for the quick race menu. */
export const QUICK_RACE_TRACKS: readonly Track[] = [CEDAR_HOLLOW, LONE_PINE, BAYSHORE];

export const DEFAULT_TRACK_ID = 'lone-pine';

export function trackById(id: string): Track {
  return TRACKS.find((t) => t.id === id) ?? LONE_PINE;
}
