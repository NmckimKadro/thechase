/**
 * A pair of hands flat out in one lane: steering to hold a line a set way
 * across the track with the gas down, the way a player runs the bottom, the
 * middle or the wall. Best lap and wall hits per lane, so a track's real fast
 * lane can be checked the way a player finds it.
 * `HANDS=1 npx vitest run tools/track-check/hands --silent=false` (PROBE_TRACKS=a,b, HANDS_LIFT=0.9 lifts to that share of the gas in the turns)
 */
import { it } from 'vitest';
import { TRACKS } from '../../src/data/tracks';
import {
  chaseTrack,
  createChaseRace,
  limits,
  pos,
  stepChase,
  turnInfo,
} from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';

it.skipIf(!process.env.HANDS)('hands in one lane', { timeout: 900_000 }, () => {
  const only = process.env.PROBE_TRACKS?.split(',');
  const lift = Number(process.env.HANDS_LIFT ?? 1);
  const rows: string[] = [];
  for (const track of TRACKS) {
    if (only && !only.includes(track.id)) continue;
    const t = chaseTrack(track, Number(process.env.CHASE_POWER ?? 1));
    if (t.pack) continue;
    if (process.env.HANDS_HIGH) t.high = Number(process.env.HANDS_HIGH);
    if (process.env.HANDS_POW) t.highPow = Number(process.env.HANDS_POW);
    if (process.env.HANDS_GRIP) t.grip *= Number(process.env.HANDS_GRIP);
    const lim = limits(t);
    const lanes = { bottom: lim.loTrack + 1, middle: (lim.loTrack + lim.hi) / 2, wall: lim.hi - 0.6 };
    const cells = Object.entries(lanes).map(([name, d]) => {
      const r = createChaseRace({
        track: t,
        seed: 1,
        laps: 4,
        entries: [{ num: '88', skill: 0.985, pace: 1 }],
        playerSlot: 0,
        cautions: false,
        setup: { step: 0, quality: 1 },
      });
      const c = r.cars[0];
      if (!c) return '';
      let walls = 0;
      while (!r.over && r.tick < 60 * 600) {
        const look = 5 + c.v * 0.32;
        const p = pos(t, c.s + look, d);
        const err = Math.atan2(p.y - c.y, p.x - c.x) - c.h;
        const e = Math.atan2(Math.sin(err), Math.cos(err));
        const ld = Math.hypot(p.x - c.x, p.y - c.y) || 1;
        const want = ((2 * Math.sin(e)) / ld) * Math.max(c.v, 2);
        const grip = t.grip;
        const cap = Math.min(c.v / 7, (CHASE.overHands * grip) / Math.max(c.v, 6));
        const inTurn = turnInfo(t, c.s).u >= 0;
        stepChase(r, {
          steer: Math.max(-1, Math.min(1, want / Math.max(cap, 1e-3))),
          gas: inTurn ? lift : 1,
          brake: 0,
        });
        for (const ev of r.events) if (ev.type === 'wall') walls++;
        r.events.length = 0;
      }
      return `${name} ${c.best.toFixed(3)} (${walls} walls)`;
    });
    rows.push(`${track.id.padEnd(14)} ${cells.join('   ')}`);
  }
  console.log('\n' + rows.join('\n'));
});
