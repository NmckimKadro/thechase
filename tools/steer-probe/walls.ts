/** Wall hits by car in a full field: npx tsx tools/steer-probe/walls.ts [track] [field] [laps] */
import { trackById } from '../../src/data/tracks';
import { at } from '../../src/render/world';
import { createSteerRace, stepSteer, drainSteerEvents } from '../../src/steer/model';

const id = process.argv[2] ?? 'crossroads';
const field = Number(process.argv[3] ?? 40);
const laps = Number(process.argv[4] ?? 8);
for (let n = 0; n < 2; n++) {
  const race = createSteerRace({ track: trackById(id), seed: 1000 + n, field, laps, playerSlot: 20, setup: 0, assist: 'full', level: 'pro' });
  race.player.ai = { turnLine: -0.4, straightLine: 0.3, margin: 0.99, target: race.player.lat, passTime: 0, passSide: 1 };
  let contacts = 0, csum = 0, big = 0, pc = 0, ticks = 0, walls = 0, sum = 0, spins = 0, inTurn = 0, afterContact = 0;
  const lastContact = new Map<number, number>();
  while (race.phase !== 'done' && ticks < 60 * 60 * 15) {
    stepSteer(race);
    ticks++;
    for (const e of drainSteerEvents(race)) {
      if (e.kind === 'contact') { contacts += 0.5; csum += (e.value ?? 0) / 2; if ((e.value ?? 0) > 12) big += 0.5; if (e.car === race.player.id) pc++; lastContact.set(e.car, ticks); if (e.other !== undefined) lastContact.set(e.other, ticks); }
      if (e.kind === 'spin') spins++;
      if (e.kind === 'wall') {
        walls++; sum += e.value ?? 0;
        const c = race.cars[e.car]!;
        if (Math.abs(at(race.world, c.s).k) > 0.0015) inTurn++;
        if (ticks - (lastContact.get(e.car) ?? -999) < 90) afterContact++;
      }
    }
  }
  const dmg = race.cars.map((c) => Math.round(c.damage)).sort((a, b) => b - a);
  console.log(`${id} seed ${n}: ${(ticks / 60).toFixed(0)} s walls ${walls} (avg hit ${(sum / Math.max(1, walls)).toFixed(1)}, in turn ${inTurn}, within 1.5 s of contact ${afterContact}) spins ${spins}`);
  console.log(`  contacts ${contacts} avg ${(csum / Math.max(1, contacts)).toFixed(1)} over 12: ${big}; yours ${pc}, your damage ${race.player.damage.toFixed(0)}`);
  console.log('  damage', dmg.join(' '));
}
