/**
 * The career ladder at launch: the regional tour, then the Truck, National and
 * Premier series (working names), lowest first.
 */
import type { Track } from '../sim';
import { classTrack } from './car-class';
import { PLAYER, type Driver } from './roster';
import { NATIONAL_SERIES, PREMIER_SERIES, TRUCK_SERIES } from './series';
import { raceTrack, REGIONAL_TOUR, type SeasonRace, type Series } from './tour';

export const LADDER: readonly Series[] = [
  REGIONAL_TOUR,
  TRUCK_SERIES,
  NATIONAL_SERIES,
  PREMIER_SERIES,
];

export function seriesById(id: string): Series | undefined {
  return LADDER.find((s) => s.id === id);
}

/** The series one step up, or null at the top. */
export function nextSeries(series: Series): Series | null {
  return LADDER[LADDER.findIndex((s) => s.id === series.id) + 1] ?? null;
}

/** A driver in a series by car number; the player in any series. */
export function driverIn(series: Series, num: string): Driver | undefined {
  if (num === PLAYER.number) return PLAYER;
  return series.drivers.find((d) => d.number === num);
}

/** A round's track as the series' cars race it. */
export function seriesTrack(series: Series, race: SeasonRace): Track {
  return classTrack(raceTrack(race), series.carClass);
}
