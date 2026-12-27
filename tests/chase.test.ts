import { describe, expect, it } from 'vitest';
import { CHASE } from '../src/chase/tuning';
import { ALL_TRACKS, HILL_COUNTRY, SENECA_HOLLOW, TRACKS } from '../src/data/tracks';
import {
  aiEntry,
  chaseLapSeconds,
  chaseTrack,
  createChaseRace,
  firstLap,
  limits,
  setupGrip,
  shakiness,
  pos,
  toTrack,
  stepChase,
  turnInfo,
  type ChaseRace,
} from '../src/chase/sim';

function field(n: number) {
  return Array.from({ length: n }, (_, i) => aiEntry(String(i + 1), 2.5 + (i % 5) * 0.5, 0, 'pro'));
}
function race(id: string, seed: number, laps = 3, n = 12): ChaseRace {
  const track = TRACKS.find((t) => t.id === id);
  if (!track) throw new Error(id);
  return createChaseRace({
    track: chaseTrack(track),
    seed,
    laps,
    entries: field(n),
    playerSlot: n - 1,
    cautions: true,
  });
}
/** Runs to the flag with the AI in every car (no hands). */
function run(r: ChaseRace, maxSeconds = 600): ChaseRace {
  for (let i = 0; i < maxSeconds * 60 && !r.over; i++) {
    stepChase(r, null);
    r.events.length = 0;
  }
  return r;
}

describe('the chase-view race', () => {
  it('runs the same race from the same seed', () => {
    const a = run(race('lone-pine', 7));
    const b = run(race('lone-pine', 7));
    expect(a.over).toBe(true);
    expect(a.order.map((c) => c.num)).toEqual(b.order.map((c) => c.num));
    expect(a.time).toBe(b.time);
    expect(a.player.x).toBe(b.player.x);
    const c = run(race('lone-pine', 8));
    expect(c.time === a.time && c.player.x === a.player.x).toBe(false);
  });

  // Twenty whole races: give a slow CI machine room.
  it('finishes on every track with every car classified', { timeout: 30_000 }, () => {
    for (const t of TRACKS) {
      const r = run(race(t.id, 3, 2, 10));
      expect(r.over, t.id).toBe(true);
      expect(new Set(r.order.map((c) => c.num)).size, t.id).toBe(10);
      expect(r.player.place, t.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('laps close to the time the menus count laps from', () => {
    for (const id of ['lone-pine', 'granite-falls', 'bayshore', 'tri-peaks', 'blue-ridge']) {
      const track = TRACKS.find((t) => t.id === id);
      if (!track) throw new Error(id);
      const r = run(race(id, 5, 4, 2));
      expect(r.stats.bestLap, id).toBeGreaterThan(0);
      const est = chaseLapSeconds(track, 1);
      expect(Math.abs(r.stats.bestLap - est) / est, id).toBeLessThan(0.08);
    }
  });

  it("follows each track's own outline", () => {
    for (const track of ALL_TRACKS) {
      const t = chaseTrack(track);
      // Round the lap and back: a point on the track maps to where it came from.
      for (let s = 1; s < t.len; s += 7)
        for (const d of [-t.o, 0, t.o]) {
          const p = pos(t, s, d);
          const back = toTrack(t, p.x, p.y);
          expect(Math.abs(back.d - d), `${track.id} d at ${s}`).toBeLessThan(0.01);
          const ds = Math.abs(back.s - s);
          expect(Math.min(ds, t.len - ds), `${track.id} s at ${s}`).toBeLessThan(0.01);
        }
      // The inside edge never folds over on the tightest turn.
      expect(t.R, track.id).toBeGreaterThan(t.o + t.apron + 12);
    }
    const peaks = TRACKS.find((x) => x.id === 'tri-peaks');
    if (!peaks) throw new Error('tri-peaks');
    expect(chaseTrack(peaks).turns.length).toBe(3);
  });

  it('runs Hill Country counterclockwise: mostly lefts, a hairpin into the long straight', () => {
    const t = chaseTrack(HILL_COUNTRY);
    expect(t.road).toBe(true);
    expect(t.out).toBe(1);
    expect(t.turns.length).toBeGreaterThanOrEqual(19);
    expect(t.turns.some((u) => u.dir < 0)).toBe(true);
    expect(t.R).toBeGreaterThan(t.o + 12);
    const solo = createChaseRace({
      track: t,
      seed: 1,
      laps: 2,
      entries: [{ num: '1', skill: 1, pace: 1 }],
      playerSlot: 0,
    });
    let walls = 0;
    for (let i = 0; i < 60 * 300 && !solo.over; i++) {
      stepChase(solo, null);
      for (const e of solo.events) if (e.type === 'wall') walls++;
      solo.events.length = 0;
    }
    expect(solo.over).toBe(true);
    expect(walls).toBe(0);
  });

  it('runs a road course: right and left turns, clean laps, a full race', () => {
    const t = chaseTrack(SENECA_HOLLOW);
    expect(t.road).toBe(true);
    expect(t.out).toBe(-1);
    expect(t.turns.filter((u) => u.dir < 0).length).toBeGreaterThan(
      t.turns.filter((u) => u.dir > 0).length,
    );
    const solo = createChaseRace({
      track: t,
      seed: 1,
      laps: 2,
      entries: [{ num: '1', skill: 1, pace: 1 }],
      playerSlot: 0,
    });
    let walls = 0;
    let grass = 0;
    for (let i = 0; i < 60 * 300 && !solo.over; i++) {
      stepChase(solo, null);
      for (const e of solo.events) if (e.type === 'wall') walls++;
      if (solo.player.onGrass) grass++;
      solo.events.length = 0;
    }
    expect(solo.over).toBe(true);
    expect(walls).toBe(0);
    expect(grass).toBe(0);
    const r = createChaseRace({
      track: t,
      seed: 4,
      laps: 2,
      entries: field(16),
      playerSlot: 8,
      cautions: true,
    });
    expect(run(r).over).toBe(true);
  });

  it('races the first lap harder on the ovals, and not on pack tracks', () => {
    const at = (id: string, seconds: number) => {
      const r = race(id, 4, 5);
      for (let i = 0; i < seconds * 60; i++) stepChase(r, null);
      return firstLap(r);
    };
    expect(at('lone-pine', 6)).toBe(1);
    expect(at('lone-pine', 75)).toBe(0);
    expect(at('bayshore', 6)).toBe(0);
  });

  it('holds two rows on the first lap where the track asks for it', () => {
    // How much of the field runs the inside half down the straights early in lap 1.
    const inside = (rows: number) => {
      let low = 0;
      let all = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const r = race('crossroads', seed, 5, 20);
        r.t.first.rows = rows;
        for (let i = 0; i < 20 * 60; i++) {
          stepChase(r, null);
          if (!r.green || i % 30) continue;
          for (const c of r.cars) {
            if (c === r.player || turnInfo(r.t, c.s).u >= 0) continue;
            all++;
            if (c.d < 0) low++;
          }
        }
      }
      return low / all;
    };
    expect(CHASE.firstLap.tracks.crossroads?.rows).toBe(1);
    expect(inside(1)).toBeGreaterThan(inside(0) + 0.1);
  });

  // Whole races again: room for a slow CI machine.
  it(
    'a driver with a car on his bumper makes mistakes, and weaker ones make more',
    { timeout: 30_000 },
    () => {
      expect(shakiness(2, 'clean')).toBeGreaterThan(shakiness(4, 'clean'));
      expect(shakiness(3, 'rookie')).toBeGreaterThan(shakiness(3, 'clean'));
      const mistakes = (n: number, seeds: number, id = 'lone-pine') => {
        let count = 0;
        for (let seed = 1; seed <= seeds; seed++) {
          const r = race(id, seed, 6, n);
          for (let i = 0; i < 600 * 60 && !r.over; i++) {
            stepChase(r, null);
            for (const e of r.events) {
              if (e.type !== 'mistake') continue;
              count++;
              // Never the player: your mistakes are your own.
              expect(e.car).not.toBe(r.player.i);
            }
            r.events.length = 0;
          }
        }
        return count;
      };
      expect(mistakes(16, 3)).toBeGreaterThan(0);
      // Nobody to crack under: a car on its own never does. Pack tracks stay as they were.
      expect(mistakes(1, 1)).toBe(0);
      expect(mistakes(16, 1, 'bayshore')).toBe(0);
    },
  );

  it('a spin brings out the caution, and the field restarts in order', async () => {
    const r = race('lone-pine', 11, 6);
    for (let i = 0; i < 60 * 20; i++) {
      stepChase(r, null);
      r.events.length = 0;
    }
    const victim = r.order[3];
    if (!victim) throw new Error('no car');
    victim.w = 9;
    victim.spin = true;
    r.events.push({ type: 'spin', car: victim.i });
    let caution = false;
    let restart = false;
    for (let i = 0; i < 60 * 30 && !restart; i++) {
      stepChase(r, null);
      for (const e of r.events) {
        if (e.type === 'caution') caution = true;
        if (e.type === 'restart') restart = true;
      }
      r.events.length = 0;
    }
    expect(caution).toBe(true);
    expect(restart).toBe(true);
    expect(r.stats.cautions).toBe(1);
    expect(run(r).over).toBe(true);
    // The race log's time runs from the first green, not the restart (Dec 15 logs had 30 s for a 12-lap race).
    const { runOf } = await import('../src/chase/run-log');
    const rec = runOf(r, {
      id: 'r-caution',
      state: 'done',
      day: '2026-12-16',
      series: 'premier',
      level: 'pro',
      where: 'quick',
      start: 12,
      stars: () => 3,
    });
    expect(rec.time).toBeGreaterThan(5 * 20);
  });

  it('restarts go green before the line, and your car rolls on its own until then', () => {
    const r = race('lone-pine', 11, 6);
    const t = r.t;
    const p = r.player;
    // Hard right and full brake through the countdown: nothing should happen.
    const hands = { steer: 1, gas: 0, brake: 1 };
    const greens: number[] = [];
    let restarted = false;
    let spun = false;
    for (let i = 0; i < 60 * 60 && greens.length < 2; i++) {
      const was = r.green;
      if (i === 60 * 20) {
        const victim = r.order[3];
        if (!victim) throw new Error('no car');
        victim.w = 9;
        victim.spin = true;
        r.events.push({ type: 'spin', car: victim.i });
        spun = true;
      }
      const d0 = p.d;
      stepChase(r, r.green ? null : hands);
      if (!r.green && restarted) expect(Math.abs(p.d - d0)).toBeLessThan(0.05);
      if (!was && r.green) {
        const lead = r.order[0];
        if (!lead) throw new Error('no leader');
        // Distance to the next start/finish line crossing.
        greens.push(Math.ceil(lead.prog / t.len) * t.len - lead.prog);
        if (spun) break;
      }
      if (r.events.some((e) => e.type === 'restart')) restarted = true;
      r.events.length = 0;
    }
    expect(restarted).toBe(true);
    expect(greens.length).toBe(2);
    for (const g of greens) {
      expect(g).toBeGreaterThan(5);
      expect(g).toBeLessThan(40);
    }
    expect(p.v).toBeGreaterThan(t.vmax * CHASE.paceSpeed * 0.9);
  });

  it('damage slows your car in full on Legend, less on Pro and not at all on Rookie', () => {
    const lap = (hurt: number) => {
      const track = TRACKS.find((t) => t.id === 'lone-pine');
      if (!track) throw new Error('lone-pine');
      const r = createChaseRace({
        track: chaseTrack(track),
        seed: 5,
        laps: 3,
        entries: [{ num: '1', skill: 1, pace: 1 }],
        playerSlot: 0,
        cautions: false,
        hurt,
      });
      r.player.damage = 80;
      run(r);
      return r.stats.bestLap;
    };
    const rookie = lap(CHASE.hurt.rookie);
    const pro = lap(CHASE.hurt.pro);
    const legend = lap(CHASE.hurt.legend);
    expect(rookie).toBeLessThan(pro);
    expect(pro).toBeLessThan(legend);
    expect(lap(1) - lap(0)).toBeGreaterThan(0.5);
  });
});

describe('the race log', () => {
  it('records laps, gaps and the margin, and sums runs up by track', async () => {
    const { runOf, paceLine, paceTable, addRun, RUN_LOG_MAX } =
      await import('../src/chase/run-log');
    const sunflower = TRACKS.find((x) => x.id === 'lone-pine');
    if (!sunflower) throw new Error('lone-pine');
    const r = createChaseRace({
      track: chaseTrack(sunflower),
      seed: 2,
      laps: 3,
      entries: field(8),
      playerSlot: 3,
      cautions: false,
    });
    run(r);
    const rec = runOf(r, {
      id: 'r-test-1',
      state: 'done',
      view: { fps: 59.6, slow: 0.02 },
      day: '2026-12-11',
      series: 'premier',
      level: 'pro',
      where: 'quick',
      start: 4,
      stars: () => 3,
    });
    expect(rec.cars).toHaveLength(7);
    expect(rec.lapTimes.length).toBe(r.stats.laps.length);
    expect(rec.best).toBeCloseTo(r.stats.bestLap, 1);
    expect(rec.fieldBest).toBeGreaterThan(0);
    expect(rec.fieldMid).toBeGreaterThanOrEqual(rec.fieldBest);
    // Cars that beat you are ahead (negative gap), the rest behind.
    for (const c of rec.cars) expect(c.gap < 0).toBe(c.place < rec.finish);
    expect(rec.margin < 0).toBe(rec.finish === 1);
    expect(paceLine(rec)).toMatch(/field/);
    // How it was driven: a speed and line for every sector of the best lap, every turn, the pedals.
    const dr = rec.drive;
    expect(dr.v).toHaveLength(dr.sectors);
    expect(dr.d).toHaveLength(dr.sectors);
    expect(dr.aiV).toHaveLength(dr.sectors);
    expect(Math.min(...dr.v)).toBeGreaterThan(10);
    expect(dr.turns).toHaveLength(r.t.turns.length);
    for (const u of dr.turns) {
      expect(u.you).toBeGreaterThan(10);
      expect(u.ai).toBeGreaterThan(10);
    }
    expect(dr.gasShare + dr.coastShare + dr.brakeShare).toBeCloseTo(1, 1);
    expect(dr.places.length).toBeGreaterThanOrEqual(rec.lapTimes.length);
    expect(dr.fps).toBe(60);
    // A live copy of the same race replaces itself in the log.
    expect(addRun([{ ...rec, state: 'live' }], rec)).toHaveLength(1);
    const table = paceTable([rec, rec]);
    expect(table).toHaveLength(1);
    expect(table[0]?.runs).toBe(2);
    expect(table[0]?.vsBest).toBeCloseTo(rec.best - rec.fieldBest, 2);
    let log: (typeof rec)[] = [];
    for (let i = 0; i < RUN_LOG_MAX + 5; i++) log = addRun(log, { ...rec, id: `r-${i}` });
    expect(log).toHaveLength(RUN_LOG_MAX);
  });
});

describe('car setup and driving styles', () => {
  const byId = (id: string) => {
    const x = ALL_TRACKS.find((y) => y.id === id);
    if (!x) throw new Error(id);
    return x;
  };
  const t = chaseTrack(byId('lone-pine'));
  const entries = Array.from({ length: 12 }, (_, i) => ({ num: String(i), skill: 1, pace: 1 }));

  it('a setup adds grip on its own side of the track and costs some on the other', () => {
    const r = createChaseRace({
      track: t,
      seed: 3,
      laps: 2,
      entries,
      playerSlot: 0,
      setup: { step: 2, quality: 0 },
    });
    const lim = limits(t);
    const me = r.player;
    const flat = { ...me, setup: 0 };
    me.d = lim.hi;
    flat.d = lim.hi;
    expect(setupGrip(t, me)).toBeGreaterThan(setupGrip(t, flat));
    me.d = lim.loTrack;
    flat.d = lim.loTrack;
    expect(setupGrip(t, me)).toBeLessThan(setupGrip(t, flat));
    // A better crew chief: the same gain, less to lose on the far side.
    expect(setupGrip(t, { ...me, setupQ: 1 })).toBeGreaterThan(setupGrip(t, me));
  });

  it('spreads the field: higher setups run higher lanes, and every style is drawn', () => {
    const big = Array.from({ length: 40 }, (_, i) => ({ num: String(i), skill: 1, pace: 1 }));
    const r = createChaseRace({ track: t, seed: 5, laps: 2, entries: big, playerSlot: 39 });
    const ai = r.cars.filter((c) => !c.player);
    const lane = (step: number) => {
      const of = ai.filter((c) => c.setup === step);
      return of.reduce((a, c) => a + c.lane, 0) / of.length;
    };
    expect(lane(2)).toBeGreaterThan(lane(0));
    expect(lane(0)).toBeGreaterThan(lane(-2));
    expect(new Set(ai.map((c) => c.style)).size).toBe(4);
    // A roster's style is kept.
    const named = createChaseRace({
      track: t,
      seed: 5,
      laps: 2,
      entries: [{ num: 'a', skill: 1, pace: 1, style: 'blocker' }, ...entries],
      playerSlot: 1,
    });
    expect(named.cars[0]?.style).toBe('blocker');
  });

  it('has no setup on superspeedways or the road course', () => {
    for (const id of ['bayshore', 'seneca-hollow', 'hill-country']) {
      const tr = chaseTrack(byId(id));
      const r = createChaseRace({
        track: tr,
        seed: 1,
        laps: 2,
        entries,
        playerSlot: 0,
        setup: { step: 2, quality: 1 },
      });
      expect(
        r.cars.every((c) => c.setup === 0),
        id,
      ).toBe(true);
      expect(setupGrip(tr, r.player), id).toBe(1);
    }
  });
});

describe('hills', () => {
  it('leaves the ovals flat and gives the road courses their real climbs', () => {
    for (const t of TRACKS) expect(chaseTrack(t).hill).toBeNull();
    for (const track of [HILL_COUNTRY, SENECA_HOLLOW]) {
      const t = chaseTrack(track);
      const h = t.hill;
      if (!h) throw new Error(track.id);
      let top = 0;
      let steep = 0;
      for (let i = 0; i < h.n; i++) {
        top = Math.max(top, h.h[i] ?? 0);
        steep = Math.max(steep, Math.abs(h.slope[i] ?? 0));
      }
      // A real climb, but no wall: between 8 and 35 m of rise as drawn, and no grade
      // the car feels over 15%.
      expect(top).toBeGreaterThan(8);
      expect(top).toBeLessThan(35);
      expect(steep * CHASE.hills.feel).toBeLessThan(0.15);
      // The lap joins up.
      expect(Math.abs((h.h[0] ?? 0) - (h.h[h.n - 1] ?? 0))).toBeLessThan(0.5);
    }
  });
  it("puts Hill Country's high point at turn 1, up the frontstretch", () => {
    const t = chaseTrack(HILL_COUNTRY);
    const h = t.hill;
    if (!h) throw new Error('no hill');
    let at = 0;
    for (let i = 1; i < h.n; i++) if ((h.h[i] ?? 0) > (h.h[at] ?? 0)) at = i;
    const s = at * h.ds;
    const t1 = t.turns[0];
    if (!t1) throw new Error('no turn');
    expect(s).toBeGreaterThan(t1.s0 - 80);
    expect(s).toBeLessThan(t1.s1 + 120);
  });
  it('slows a car up a climb and runs it on down a hill', () => {
    const track = chaseTrack(HILL_COUNTRY);
    const h = track.hill;
    if (!h) throw new Error('no hill');
    // The steepest climb and drop on a straight (a turn scrubs speed of its own), each coasted from the same speed.
    const inTurn = (s: number) => track.turns.some((u) => s > u.s0 - 30 && s < u.s1 + 10);
    let up = 0;
    let down = 0;
    for (let i = 0; i < h.n; i++) {
      if (inTurn(i * h.ds)) continue;
      if ((h.slope[i] ?? 0) > (h.slope[up] ?? 0)) up = i;
      if ((h.slope[i] ?? 0) < (h.slope[down] ?? 0)) down = i;
    }
    const coast = (i: number) => {
      const r = createChaseRace({ track, seed: 1, laps: 2, entries: field(1), playerSlot: 0 });
      r.green = true;
      const c = r.player;
      const s = i * h.ds - 20;
      const p = pos(track, s, 0);
      const ta = Math.atan2(pos(track, s + 1, 0).y - p.y, pos(track, s + 1, 0).x - p.x);
      Object.assign(c, {
        x: p.x,
        y: p.y,
        s,
        d: 0,
        h: ta,
        vx: Math.cos(ta) * 30,
        vy: Math.sin(ta) * 30,
        v: 30,
      });
      for (let k = 0; k < 60; k++) stepChase(r, { steer: 0, gas: 0, brake: 0 });
      return c.v;
    };
    expect(coast(up)).toBeLessThan(coast(down) - 1);
  });
});
