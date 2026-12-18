/** Car classes: what changes from one series' cars to the next. */
import type { Track } from '../sim';

/**
 * How a series' cars differ (Nolan, Dec 8: lower series have less power and
 * are easier to drive; the Premier car is the fastest by a good margin).
 * `power` scales top speed and the pull in the race, and grip on the ovals
 * that aren't pack tracks (`CHASE.powerGrip`), so lap times grow and a slower
 * car still lifts for the turns (TUNING.md, Car classes).
 */
export interface CarClass {
  id: 'stock' | 'truck' | 'national' | 'premier';
  /** "Stock car", "Pickup", ... */
  name: string;
  /** Every speed × this (the Premier car is 1). */
  power: number;
  /** Shown speed at the class's base speed, as a share of the track's `mph`. */
  mph: number;
}

export const CAR_CLASSES: Record<CarClass['id'], CarClass> = {
  stock: {
    id: 'stock',
    name: 'Stock car',
    power: 0.84,
    mph: 0.91,
  },
  truck: {
    id: 'truck',
    name: 'Pickup',
    power: 0.9,
    mph: 0.97,
  },
  national: {
    id: 'national',
    name: 'Stock car',
    power: 0.95,
    mph: 1.03,
  },
  premier: {
    id: 'premier',
    name: 'Premier stock car',
    power: 1,
    mph: 1.08,
  },
};

/**
 * A track as a car class races it: the class's power and the speed shown.
 * Laps take longer with less power, and race lengths count laps from that lap
 * (`lapsFor`), so a race takes about the same minutes in every series.
 */
export function classTrack(track: Track, cls: CarClass): Track {
  return {
    ...track,
    mph: Math.round(track.mph * cls.mph),
    power: cls.power,
  };
}
