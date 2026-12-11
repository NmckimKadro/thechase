/**
 * The road course driver: a lone car's lap by how much of the tires the line
 * plans on, then races. `ROAD_RACES=6 npx vitest run tools/road-probe --silent=false`
 * (ROAD_RACES=n races, 0 for the lone laps only; ROAD_LEVEL=pro; ROAD_K=0.9,0.95 to sweep the line's share of grip).
 */
import { it } from 'vitest';
import { ROAD_COURSES } from '../../src/data/tracks';
import { aiEntry, chaseTrack, createChaseRace, roadLine, stepChase } from '../../src/chase/sim';
import { sample } from '../../src/chase/line';
import { TEMPLATES } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';

const RACES = Number(process.env.ROAD_RACES ?? 0);
const LEVEL = (process.env.ROAD_LEVEL ?? 'pro') as Difficulty;
const KS = process.env.ROAD_K?.split(',').map(Number);

it.skipIf(process.env.ROAD_RACES === undefined)('road probe', { timeout: 900_000 }, () => {
  const out: string[] = [];
  for (const track of ROAD_COURSES) {
    const k0 = TEMPLATES.road.cornerK;
    for (const k of KS ?? [k0]) {
      TEMPLATES.road.cornerK = k;
      const t = chaseTrack(track);
      const L = roadLine(t);
      for (const skill of [1, 0.945]) {
        const solo = createChaseRace({ track: t, seed: 1, laps: 4, entries: [{ num: '1', skill, pace: 1 }], playerSlot: 0, cautions: false });
        let grass = 0;
        let walls = 0;
        let off = 0;
        let slide = 0;
        let pedal = 0;
        let last = 0;
        while (!solo.over && solo.tick < 60 * 400) {
          stepChase(solo, null);
          const c = solo.player;
          if (c.onGrass) grass++;
          for (const e of solo.events) if (e.type === 'wall') walls++;
          solo.events.length = 0;
          if (c.lap >= 1) off = Math.max(off, Math.abs(c.d - sample(L, L.d, c.s)));
          slide = Math.max(slide, Math.abs(c.slip));
          // How jumpy the pedals are: the average change per tick.
          const p = c.gas - c.brake;
          pedal += Math.abs(p - last);
          last = p;
        }
        out.push(
          `${track.id} K ${k} skill ${skill}: lap ${solo.stats.bestLap.toFixed(2)} (plan ${L.lap.toFixed(2)}) grass ${grass} walls ${walls} off line ${off.toFixed(2)} m slide ${slide.toFixed(2)} pedal ${(pedal / solo.tick).toFixed(3)}`,
        );
      }
    }
    TEMPLATES.road.cornerK = k0;
    const t = chaseTrack(track);
    for (const slot of [0, 12, 23]) {
      const places: number[] = [];
      let cautions = 0;
      let grass = 0;
      let passes = 0;
      let spread = 0;
      let leadChanges = 0;
      let beside = 0;
      let ticks = 0;
      for (let seed = 1; seed <= RACES; seed++) {
        const entries = Array.from({ length: 24 }, (_, i) => aiEntry(String(i), 4.5 - (i / 23) * 2.5, 0, LEVEL));
        entries[slot] = { num: 'P', skill: aiEntry('P', 4, 0, LEVEL).skill, pace: 1 };
        const r = createChaseRace({ track: t, seed, laps: 6, entries, playerSlot: slot });
        let leader = -1;
        let lapWas = 0;
        const was = new Map<number, number>();
        while (!r.over && r.tick < 60 * 900) {
          stepChase(r, null);
          r.events.length = 0;
          if (r.green && r.caution === 0) {
            for (const c of r.cars) if (c.onGrass) grass++;
            const l = r.order[0];
            if (l && l.i !== leader) {
              if (leader >= 0) leadChanges++;
              leader = l.i;
            }
            // Spots gained from one lap to the next, after the first lap sorts the grid out.
            const lap = r.order[0]?.lap ?? 0;
            if (lap > lapWas) {
              lapWas = lap;
              for (const c of r.cars) {
                const b = was.get(c.i);
                if (b !== undefined && c.place < b) passes += b - c.place;
                was.set(c.i, c.place);
              }
            }
            if (lap >= 1 && r.tick % 6 === 0) {
              ticks += r.cars.length;
              for (const c of r.cars)
                if (r.cars.some((o) => o !== c && Math.abs(o.prog - c.prog) < 4.5 && Math.abs(o.d - c.d) > 1.6)) beside++;
            }
          }
        }
        const lead = r.order[0];
        const tail = r.order[r.order.length - 1];
        if (lead && tail) spread += (lead.prog - tail.prog) / t.len;
        places.push(r.player.place);
        cautions += r.stats.cautions;
      }
      out.push(
        `${track.id} ${LEVEL} 4-star from P${slot + 1} of 24, 6 laps: ${places.join(',')} | spots gained lap to lap ${(passes / RACES / 5).toFixed(1)} a lap, side by side ${((100 * beside) / Math.max(1, ticks)).toFixed(0)}% of the time, lead changes ${(leadChanges / RACES).toFixed(1)}, cautions ${(cautions / RACES).toFixed(1)}, car-seconds on grass ${(grass / 60 / RACES).toFixed(1)}, first to last ${(spread / RACES).toFixed(2)} laps`,
      );
    }
  }
  console.log('\n' + out.join('\n'));
});
