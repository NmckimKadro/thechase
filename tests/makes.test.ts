import { describe, expect, it } from 'vitest';
import { LADDER } from '../src/data/ladder';
import { MAKES, MAKE_IDS, MAKE_SIZE } from '../src/data/makes';
import { seriesDrivers, STARTER_TEAMS } from '../src/data/tour';
import { MAKE_INK } from '../src/render/palette';
import {
  careerBoard,
  careerSponsorOffers,
  carTeam,
  closeSeason,
  finishRace,
  newCareer,
  playerTeam,
  raceSetup,
  seriesOf,
  signSponsor,
} from '../src/career/career';
import { addResult } from '../src/career/season';
import { simulateRace } from '../src/career/schedule';
import { teamRecord, lineupRows } from '../src/ui/teams';
import { runBotRace } from '../src/sim';
import { PLAYER } from '../src/data/roster';

describe('car makes', () => {
  it('draws every badge on the same grid in known colors', () => {
    for (const id of MAKE_IDS) {
      const m = MAKES[id];
      expect(m.pixels, id).toHaveLength(MAKE_SIZE.h);
      for (const row of m.pixels) {
        expect(row, id).toHaveLength(MAKE_SIZE.w);
        for (const ch of row) if (ch !== '.') expect(MAKE_INK[ch], `${id} ${ch}`).toBeDefined();
      }
    }
  });

  it('gives every team the make of the real team it nods to', () => {
    for (const s of LADDER) {
      for (const t of s.teams) expect(MAKE_IDS, `${s.id} ${t.name}`).toContain(t.make);
    }
    for (const t of STARTER_TEAMS) expect(MAKE_IDS).toContain(t.make);
    const make = (name: string) =>
      LADDER.flatMap((s) => s.teams).find((t) => t.name === name)?.make;
    expect(make('Trident Garage')).toBe('kaze');
    expect(make("Captain's Racing")).toBe('pioneer');
    expect(make('Senior Motorsports')).toBe('crestline');
    // Every make races somewhere on the ladder.
    const used = new Set(LADDER.flatMap((s) => s.teams.map((t) => t.make)));
    expect(used.size).toBe(MAKE_IDS.length);
  });

  it('knows the team of every car in a career race, yours included', () => {
    const c = newCareer(5, 'pro', 'short', {
      name: { first: 'A', last: 'B' },
      face: 0,
      teamId: 'low-gap',
    });
    expect(playerTeam(c)).toEqual({ name: 'Van Halt Motorsports', make: 'crestline' });
    expect(carTeam(c, PLAYER.number)?.name).toBe('Van Halt Motorsports');
    for (const d of seriesDrivers(seriesOf(c)))
      expect(carTeam(c, d.number), d.number).not.toBeNull();
  });
});

describe('sponsor signing', () => {
  it('starts without a sponsor, pays nothing until one is signed', () => {
    let c = newCareer(9, 'pro', 'short');
    expect(c.sponsor).toBeNull();
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race');
    expect(setup.goal.bonus).toBe(0);
    const out = finishRace(c, runBotRace(setup.config, 300).race, setup.goal);
    expect(out.report.sponsor).toBe(0);
    const deal = careerSponsorOffers(out.career)[0];
    if (!deal) throw new Error('no offer');
    c = signSponsor(out.career, deal);
    expect(c.sponsor?.sponsor.name).toBe(deal.sponsor.name);
  });

  it('ends a deal at the close of its last season, and carries a longer one', () => {
    let c = newCareer(11, 'pro', 'short');
    const series = seriesOf(c);
    for (const r of series.schedule) {
      const res = simulateRace(series, r, c.seed, c.year);
      c = { ...c, season: addResult(series, c.season, res.order, res.led) };
    }
    const offers = careerSponsorOffers(c);
    const one = offers[0];
    if (!one) throw new Error('no offer');
    const last = closeSeason(signSponsor(c, { ...one, seasons: 1 })).career;
    expect(last.sponsor).toBeNull();
    const longer = closeSeason(signSponsor(c, { ...one, seasons: 3 })).career;
    expect(longer.sponsor?.seasons).toBe(2);
  });
});

describe('team board details', () => {
  it('lists each team with its make, drivers and last season', () => {
    let c = newCareer(13, 'pro', 'short');
    const series = seriesOf(c);
    for (const r of series.schedule) {
      const res = simulateRace(series, r, c.seed, c.year);
      c = { ...c, season: addResult(series, c.season, res.order, res.led) };
    }
    const rows = careerBoard(c);
    expect(rows.length).toBeGreaterThan(0);
    const wins = { total: 0 };
    for (const row of rows.filter((r) => r.seriesId === series.id)) {
      expect(MAKE_IDS).toContain(row.make);
      expect(row.lineup).not.toContain(PLAYER.number);
      expect(lineupRows(series, row.lineup)).toHaveLength(row.lineup.length);
      const rec = teamRecord(c.season, row.lineup);
      wins.total += rec.wins;
      if (row.lineup.length > 0) expect(rec.best).toBeGreaterThan(0);
    }
    // Every race was won by somebody on a team.
    expect(wins.total).toBe(series.schedule.length);
  });
});
