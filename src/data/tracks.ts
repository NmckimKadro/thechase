/**
 * The tracks. All fictional. One of each kind for now; the career adds more.
 * Geometry is in track units (a car is 13 long); `miles` and `mph` are what the
 * player sees.
 */
import { createOval, type Track } from '../sim';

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

export const TRACKS: readonly Track[] = [CEDAR_HOLLOW, LONE_PINE, BAYSHORE];

export const DEFAULT_TRACK_ID = 'lone-pine';

export function trackById(id: string): Track {
  return TRACKS.find((t) => t.id === id) ?? LONE_PINE;
}
