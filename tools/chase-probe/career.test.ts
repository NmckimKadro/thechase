/**
 * A career season as the chase race runs it: the test driver in a career car (your team's
 * shops, your ratings, your crew chief) against the series' real field with its teams' cars,
 * race after race, from the grid the career gives it and from 13th.
 * `CAREER_PROBE=1 npx vitest run tools/chase-probe/career --silent=false`
 * (PROBE_SERIES=premier, PROBE_LEVEL=legend, PROBE_STARS=5 your ratings, PROBE_CHIEF=5 the chief's
 * stars (intermediate specialist), PROBE_TEAM=0 the series' best team (1 the next...),
 * PROBE_SKILL=1.028 the test driver's hands (a 5-star Legend AI driver), PROBE_ROUNDS=n, PROBE_SKIP_PACK=1).
 */
import { it } from 'vitest';
import { newCareer, raceSetup, type Career } from '../../src/career/career';
import { addResult, seasonRank } from '../../src/career/season';
import { newShop } from '../../src/career/facilities';
import { ratingFor } from '../../src/career/driver';
import { salaryFor } from '../../src/career/crew-chief';
import { seriesById } from '../../src/data/ladder';
import { setActiveRoster } from '../../src/data/roster';
import { seriesDrivers, teamRating } from '../../src/data/tour';
import { aiEntry, chaseTrack, createChaseRace, stepChase, type ChaseEntry } from '../../src/chase/sim';
import { CHASE } from '../../src/chase/tuning';
import type { Difficulty } from '../../src/sim';

it.skipIf(!process.env.CAREER_PROBE)('career probe', { timeout: 3_600_000 }, () => {
  const series = seriesById(process.env.PROBE_SERIES ?? 'premier');
  if (!series) throw new Error('no such series');
  const level = (process.env.PROBE_LEVEL ?? 'legend') as Difficulty;
  const stars = Number(process.env.PROBE_STARS ?? 5);
  const chiefStars = Number(process.env.PROBE_CHIEF ?? 5);
  const skill = Number(process.env.PROBE_SKILL ?? 1.028);
  const teams = [...series.teams].sort((a, b) => teamRating(b) - teamRating(a));
  const team = teams[Number(process.env.PROBE_TEAM ?? 0)] ?? teams[0]!;
  const rating = ratingFor(stars);
  let career: Career = {
    ...newCareer(7, level, 'short'),
    seriesId: series.id,
    season: { ...newCareer(7, level, 'short').season, results: [] },
    shop: newShop(team.facilities),
    driver: {
      ...newCareer(7, level, 'short').driver,
      ratings: {
        short: rating,
        intermediate: rating,
        superspeedway: rating,
        drafting: rating,
        racecraft: rating,
        restarts: rating,
      },
    },
    chief: {
      id: 'probe',
      name: 'Probe Chief',
      stars: chiefStars,
      specialty: 'intermediate',
      salary: salaryFor(chiefStars),
      age: 50,
    },
    contract: { seriesId: series.id, teamId: team.id, teamName: team.name, seasons: 2, salary: 0 },
    team: team.name,
  };
  setActiveRoster(seriesDrivers(series), series.carClass.id);
  const rounds = Math.min(Number(process.env.PROBE_ROUNDS ?? series.schedule.length), series.schedule.length);
  const rows: string[] = [];
  const tally = { grid: [] as number[], fin: [] as number[], wins: 0, fin13: [] as number[], wins13: 0, changes: [] as number[] };
  for (let k = 0; k < rounds; k++) {
    const rs = raceSetup(career);
    if (!rs) break;
    const cfg = rs.config;
    const t = chaseTrack(rs.track, rs.track.power ?? 1);
    const traits = cfg.aiTraits ?? [];
    const ai: ChaseEntry[] = (cfg.aiNumbers ?? []).map((num, i) => {
      const tr = traits[i];
      return {
        ...aiEntry(num, tr?.rating ?? 3, tr?.car ?? 0, level),
        ...(tr?.style ? { style: tr.style } : {}),
        ...(tr?.balance !== undefined ? { balance: tr.balance } : {}),
        ...(tr?.grip !== undefined ? { grip: tr.grip } : {}),
      };
    });
    const run = (slot: number) => {
      const entries = [...ai];
      entries.splice(slot, 0, { num: '88', skill, pace: 1 });
      const r = createChaseRace({
        track: t,
        seed: cfg.seed,
        laps: cfg.laps,
        entries,
        playerSlot: slot,
        cautions: level !== 'rookie',
        hurt: CHASE.hurt[level],
        ...(cfg.car ? { car: { speed: cfg.car.speed, grip: cfg.car.grip, damage: cfg.car.damage } } : {}),
        ...(cfg.setup ? { setup: cfg.setup } : {}),
      });
      let leader = '';
      let changes = 0;
      while (!r.over && r.tick < 60 * 1200) {
        stepChase(r, null);
        r.events.length = 0;
        const now = r.order[0]?.num ?? '';
        if (r.green && leader && now !== leader) changes++;
        if (r.green) leader = now;
      }
      const place = r.order.findIndex((c) => c.player) + 1;
      const best = r.stats.bestLap;
      return { r, place, best, changes };
    };
    const a = run(cfg.playerSlot);
    const b = run(12);
    if (process.env.PROBE_SKIP_PACK && t.pack) {
      // still advance the season
    } else {
      tally.grid.push(cfg.playerSlot + 1);
      tally.fin.push(a.place);
      tally.fin13.push(b.place);
      tally.changes.push(a.changes);
      if (a.place === 1) tally.wins++;
      if (b.place === 1) tally.wins13++;
    }
    rows.push(
      `${String(k + 1).padStart(2)} ${rs.track.id.padEnd(14)} ${t.pack ? 'pack' : '    '} grid ${String(cfg.playerSlot + 1).padStart(2)} -> ${String(a.place).padStart(2)}  | 13th -> ${String(b.place).padStart(2)}  laps ${cfg.laps} best ${a.best.toFixed(2)} field ${a.r.stats.fieldBest.toFixed(2)} lead changes ${a.changes}`,
    );
    career = {
      ...career,
      season: addResult(series, career.season, a.r.order.map((c) => c.num), []),
    };
  }
  // Where the season's points left you (from your grid spot), Chase included.
  rows.push(`points: ${seasonRank(series, career.season, '88')} of ${series.fieldSize}`);
  const avg = (x: number[]) => (x.reduce((p, q) => p + q, 0) / Math.max(1, x.length)).toFixed(1);
  rows.push(
    `${series.id} ${level} ${team.name} (shop ${teamRating(team).toFixed(1)}) stars ${stars} chief ${chiefStars} skill ${skill}: grid avg ${avg(tally.grid)}, finish avg ${avg(tally.fin)}, wins ${tally.wins}/${tally.fin.length} | from 13th avg ${avg(tally.fin13)}, wins ${tally.wins13} | lead changes a race ${avg(tally.changes)}`,
  );
  console.log('\n' + rows.join('\n'));
});
