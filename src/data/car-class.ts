/** Car classes: what changes from one series' cars to the next. */
import type { Track } from '../sim';

/**
 * How a series' cars differ. The sim runs every class at the same internal
 * speed (lap times and race lengths stay put); `mph` scales the speed shown,
 * and `draft` and `tireWear` change how the races play.
 */
export interface CarClass {
  id: 'stock' | 'truck' | 'national' | 'premier';
  /** "Stock car", "Pickup", ... */
  name: string;
  /** Shown speed as a share of the regional stock car's. */
  mph: number;
  /** Draft strength as a share of the track's: trucks punch a big hole in the air. */
  draft: number;
  /** Tire wear as a share of the track's. */
  tireWear: number;
}

export const CAR_CLASSES: Record<CarClass['id'], CarClass> = {
  stock: { id: 'stock', name: 'Stock car', mph: 1, draft: 1, tireWear: 1 },
  truck: { id: 'truck', name: 'Pickup', mph: 0.94, draft: 1.35, tireWear: 0.9 },
  national: { id: 'national', name: 'Stock car', mph: 1.03, draft: 1.05, tireWear: 1 },
  premier: { id: 'premier', name: 'Premier stock car', mph: 1.08, draft: 0.95, tireWear: 1.15 },
};

/** A track as a car class races it: the class's draft, tire wear and speed shown. */
export function classTrack(track: Track, cls: CarClass): Track {
  if (cls.draft === 1 && cls.tireWear === 1 && cls.mph === 1) return track;
  return {
    ...track,
    draft: track.draft * cls.draft,
    tireWear: track.tireWear * cls.tireWear,
    mph: Math.round(track.mph * cls.mph),
  };
}
