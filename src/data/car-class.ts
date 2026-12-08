/** Car classes: what changes from one series' cars to the next. */
import type { Track } from '../sim';

/**
 * How a series' cars differ (Nolan, Dec 8: lower series have less power and
 * are easier to drive; the Premier car is the fastest by a good margin).
 * `power` scales every speed in the sim, so lap times grow and the brakes
 * (the same in every class) stop a slower car sooner. `handling` widens how
 * far over a turn's speed you can enter before the car goes loose, and how
 * long it hangs on before sliding up. The corners keep the same share of the
 * straightaway speed in every class: more corner grip let a perfect driver
 * run away with lower-series races (TUNING.md, Car classes).
 */
export interface CarClass {
  id: 'stock' | 'truck' | 'national' | 'premier';
  /** "Stock car", "Pickup", ... */
  name: string;
  /** Every speed × this (the Premier car is 1). */
  power: number;
  /** × the CORNER_FEEL margin and LINE.slideSeconds: over 1 is more forgiving. */
  handling: number;
  /** Shown speed at the class's base speed, as a share of the track's `mph`. */
  mph: number;
  /** Draft strength as a share of the track's: trucks punch a big hole in the air. */
  draft: number;
}

export const CAR_CLASSES: Record<CarClass['id'], CarClass> = {
  stock: {
    id: 'stock',
    name: 'Stock car',
    power: 0.84,
    handling: 2,
    mph: 0.91,
    draft: 1,
  },
  truck: {
    id: 'truck',
    name: 'Pickup',
    power: 0.9,
    handling: 1.6,
    mph: 0.97,
    draft: 1.35,
  },
  national: {
    id: 'national',
    name: 'Stock car',
    power: 0.95,
    handling: 1.3,
    mph: 1.03,
    draft: 1.05,
  },
  premier: {
    id: 'premier',
    name: 'Premier stock car',
    power: 1,
    handling: 1,
    mph: 1.08,
    draft: 0.95,
  },
};

/**
 * A track as a car class races it: the class's power and handling, its
 * draft and the speed shown. The typical lap time grows with less power, so a
 * race length still takes about the same minutes.
 */
export function classTrack(track: Track, cls: CarClass): Track {
  return {
    ...track,
    draft: track.draft * cls.draft,
    mph: Math.round(track.mph * cls.mph),
    lapSeconds: track.lapSeconds / cls.power,
    power: cls.power,
    handling: cls.handling,
  };
}
