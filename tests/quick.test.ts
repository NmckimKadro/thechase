import { describe, expect, it } from 'vitest';

function must<T>(v: T | undefined): T {
  if (v === undefined) throw new Error('missing');
  return v;
}
import { LADDER } from '../src/data/ladder';
import { NATIONAL_SERIES, PREMIER_SERIES, TRUCK_SERIES } from '../src/data/series';
import { NATIONAL_PAINT, PREMIER_PAINT, TRUCK_PAINT } from '../src/data/paint';
import {
  quickDriver,
  quickDrivers,
  quickFieldCount,
  quickRoster,
  quickSeries,
  shortTrackName,
  stepDriver,
  stepSeries,
  stepTrack,
  TRACKS_AZ,
} from '../src/ui/quick';

describe('quick race picks', () => {
  it('lists the tracks A to Z and steps round both ways', () => {
    const names = TRACKS_AZ.map((t) => t.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const first = must(TRACKS_AZ[0]);
    const last = must(TRACKS_AZ[TRACKS_AZ.length - 1]);
    expect(stepTrack(first.id, -1)).toBe(last);
    expect(stepTrack(last.id, 1)).toBe(first);
  });

  it('steps through the four series and wraps', () => {
    expect(stepSeries('premier', 1).id).toBe(must(LADDER[0]).id);
    expect(stepSeries('regional', -1).id).toBe('premier');
    expect(quickSeries('nope').id).toBe('premier');
  });

  it('every series offers its drivers, each number once, wrapping round', () => {
    for (const s of LADDER) {
      const list = quickDrivers(s);
      expect(list.length).toBeGreaterThan(20);
      expect(new Set(list.map((d) => d.number)).size).toBe(list.length);
      expect(stepDriver(s, must(list[list.length - 1]).number, 1)).toBe(list[0]);
    }
  });

  it('falls back to the first driver for a number the series lacks', () => {
    expect(quickDriver(PREMIER_SERIES, '0')).toBe(quickDrivers(PREMIER_SERIES)[0]);
  });

  it('fills the field with the rest of the series, never you', () => {
    for (const s of LADDER) {
      for (const size of [10, 20, 40] as const) {
        const me = must(quickDrivers(s)[3]);
        const ai = quickRoster(s, me.number, size);
        expect(ai).not.toContain(me);
        expect(ai.length + 1).toBe(quickFieldCount(s, size));
        expect(ai.length + 1).toBeLessThanOrEqual(size);
      }
    }
  });

  it('paints every Premier car in its number scheme', () => {
    for (const d of PREMIER_SERIES.drivers) expect(d.sponsor).toBe(PREMIER_PAINT[d.number]);
    expect(PREMIER_PAINT['22']?.primary).toBe('#f6c915');
  });

  it('gives every Truck, National and Premier car the parody sponsor for its number', () => {
    const sets = [
      [TRUCK_SERIES, TRUCK_PAINT],
      [NATIONAL_SERIES, NATIONAL_PAINT],
      [PREMIER_SERIES, PREMIER_PAINT],
    ] as const;
    for (const [series, paint] of sets) {
      for (const d of series.drivers) expect(d.sponsor).toBe(paint[d.number]);
      // Every number in the map has a car, and no two cars share a sponsor.
      const numbers = new Set(series.drivers.map((d) => d.number));
      for (const num of Object.keys(paint)) expect(numbers.has(num)).toBe(true);
      const names = series.drivers.map((d) => d.sponsor.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('shortens track names for the stepper', () => {
    expect(shortTrackName('Sand Coast International Speedway')).toBe('Sand Coast');
    expect(shortTrackName('Queen City Motor Speedway')).toBe('Queen City');
    expect(shortTrackName('The Handle')).toBe('The Handle');
  });
});
