/**
 * Free steering probe: races with the bot in your car and counts how much
 * racing happens. Run: npx tsx tools/steer-probe/probe.ts [races] [laps]
 */
import { trackById, TRACKS } from '../../src/data/tracks';
import { createSteerRace, stepSteer, drainSteerEvents, position, lapTimes, type Level } from '../../src/steer/model';

const RACES = Number(process.argv[2] ?? 6);
const LAPS = Number(process.argv[3] ?? 10);
const level = (process.env.LEVEL ?? 'pro') as Level;
const IDS = process.env.TRACK_IDS === 'all' ? TRACKS.map((t) => t.id) : (process.env.TRACK_IDS?.split(',') ?? ['lone-pine', 'cedar-hollow', 'blue-ridge', 'bayshore']);
for (const id of IDS) {
  let passes = 0, leads = 0, finish = 0, contacts = 0, spins = 0, walls = 0, best = 0, fieldBest = 0, gained = 0;
  for (let n = 0; n < RACES; n++) {
    const race = createSteerRace({ track: trackById(id), seed: 1000 + n, field: 12, laps: LAPS, playerSlot: 7, setup: 0, assist: 'full', level });
    race.player.ai = { turnLine: -0.4, straightLine: 0.3, margin: 0.99, target: race.player.lat, passTime: 0, passSide: 1 };
    let prev = race.order.map((c) => c.id);
    let leader = race.order[0]?.id;
    let ticks = 0;
    while (race.phase !== 'done' && ticks < 60 * 60 * 15) {
      stepSteer(race);
      ticks++;
      for (const e of drainSteerEvents(race)) {
        if (e.kind === 'contact') contacts += 0.5;
        if (e.kind === 'spin') spins++;
        if (e.kind === 'wall') walls++;
      }
      if (race.phase !== 'race' || ticks % 30) continue;
      const now = race.order.map((c) => c.id);
      for (let i = 0; i < now.length; i++) {
        const was = prev.indexOf(now[i] ?? -1);
        if (was > i) passes += was - i;
      }
      prev = now;
      if (race.order[0]?.id !== leader) { leads++; leader = race.order[0]?.id; }
    }
    finish += position(race, race.player);
    gained += 8 - position(race, race.player);
    const pl = lapTimes(race, race.player);
    best += Math.min(...pl);
    fieldBest += Math.min(...race.cars.flatMap((c) => lapTimes(race, c)));
  }
  const r = (x: number) => (x / RACES).toFixed(1);
  console.log(`${id.padEnd(13)} passes/race ${r(passes)}  lead changes ${r(leads)}  bot finish ${r(finish)} (from 8)  contacts ${r(contacts)} spins ${r(spins)} walls ${r(walls)}  best ${(best / RACES).toFixed(2)} field ${(fieldBest / RACES).toFixed(2)}`);
}
