import { describe, expect, it } from 'vitest';
import {
  careerSponsorOffers,
  finishRace,
  newCareer,
  raceSetup,
  signSponsor,
  type Career,
} from '../src/career/career';
import { runBotRace } from '../src/sim';
import {
  fanPercent,
  homeView,
  shortCount,
  shortMoney,
  streakLabel,
  streakNote,
  tableRows,
} from '../src/ui/home';

function afterRaces(n: number): Career {
  let c = newCareer(7, 'pro', 'short');
  const deal = careerSponsorOffers(c)[0];
  if (!deal) throw new Error('no offer');
  c = signSponsor(c, deal);
  for (let i = 0; i < n; i++) {
    const setup = raceSetup(c);
    if (!setup) throw new Error('no race');
    c = finishRace(c, runBotRace(setup.config, 600).race, setup.goal).career;
  }
  return c;
}

describe('home screen', () => {
  it('teaches first, then offers a career', () => {
    expect(homeView(null, false).hero.kind).toBe('learn');
    const v = homeView(null, true);
    expect(v.hero.kind).toBe('start');
    expect(v.buttons.map((b) => b.id)).toEqual([]);
    expect(v.strip).toEqual([]);
    expect(v.table).toBeNull();
    expect(v.money).toBeNull();
  });

  it('puts the next race on the strip before the first race', () => {
    const v = homeView(newCareer(1, 'pro', 'short'), true);
    expect(v.series).toBe('Regional Stock Car Tour');
    expect(v.sub).toBe('Season 1 · Round 1 of 11');
    expect(v.year).toBe('Year 1');
    expect(v.money).toBe('50 CC');
    expect(v.hero.kind).toBe('race');
    expect(v.buttons.map((b) => b.id)).toEqual(['garage', 'office', 'record']);
    // No race run yet: the strip starts at the next race.
    expect(v.strip.map((n) => n.state)).toEqual(['next', 'later', 'later']);
    expect(v.strip[0]?.label).toBe('Round 1');
    expect(v.strip[0]?.result).toMatch(/start P\d+$/);
    // Each race still to run says where the track is.
    expect(v.strip[0]?.result).toMatch(/^[A-Z][\w .]+, [A-Z]{2} · start P\d+$/);
    expect(v.strip[1]?.result).toMatch(/, [A-Z]{2}$|^(Short|Intermediate|Superspeedway)$/);
    // Before the first race the market is open, and the sponsor box says so.
    expect(v.deal).toEqual({ line: 'Sign a sponsor', open: true });
    expect(v.table?.rows.some((r) => r.me)).toBe(true);
    expect(v.table?.rows.every((r) => r.pos === null)).toBe(true);
    if (v.hero.kind === 'race') expect(v.hero.note).not.toBeNull();
    // A new career has no sponsor: the main button picks one first.
    expect(v.needSponsor).toBe(true);
    // Your team leads the top bar, and every row on the pylon has a team.
    expect(v.team?.name).toBe('Cousin-in-Law Motorsports');
    expect(v.table?.rows.every((r) => r.team !== null)).toBe(true);
  });

  it('shows the last finish, the points table and the goal after a few races', () => {
    const c = afterRaces(2);
    const v = homeView(c, true);
    expect(v.sub).toBe('Season 1 · Round 3 of 11');
    expect(v.strip.map((n) => n.state)).toEqual(['done', 'next', 'later']);
    expect(v.strip[0]?.label).toBe('Round 2');
    expect(v.strip[0]?.result).toMatch(/^(Won|P\d+)$/);
    const rows = v.table?.rows ?? [];
    expect(rows.length).toBe(5);
    expect(rows[0]?.pos).toBe(1);
    expect(rows.filter((r) => r.me)).toHaveLength(1);
    expect(v.deal?.open).toBe(false);
    expect(v.needSponsor).toBe(false);
    expect(v.deal?.line).toMatch(/\+\d+ CC$/);
    expect(v.stars).toBeGreaterThan(0);
    if (v.hero.kind === 'race') expect(v.hero.note).toBeNull();
  }, 30_000);

  it('keeps the last three rounds on the strip at the end of a season', () => {
    const v = homeView(afterRaces(11), true);
    expect(v.hero.kind).toBe('season-over');
    expect(v.strip.map((n) => n.label)).toEqual(['Round 9', 'Round 10', 'Round 11']);
    expect(v.strip.every((n) => n.state === 'done')).toBe(true);
  }, 60_000);

  it('writes your name in the table like the other drivers', () => {
    const c = newCareer(1, 'pro', 'short', {
      name: { first: 'Nolan', last: 'Reed' },
      face: 0,
      teamId: '',
    });
    expect(homeView(c, true).table?.rows.find((r) => r.me)?.name).toBe('N. Reed');
  });

  it('keeps you in the table: the leader, then the cars around you', () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ pos: i + 1, me: i === 11 }));
    expect(tableRows(rows).map((r) => r.pos)).toEqual([1, 10, 11, 12, 13]);
    expect(tableRows(rows.map((r, i) => ({ ...r, me: i === 2 }))).map((r) => r.pos)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(tableRows(rows.map((r, i) => ({ ...r, me: i === 19 }))).map((r) => r.pos)).toEqual([
      1, 17, 18, 19, 20,
    ]);
  });

  it('fills the fan bar on a log scale', () => {
    expect(fanPercent(50)).toBe(0);
    expect(fanPercent(100)).toBe(0);
    expect(fanPercent(1_000)).toBe(33);
    expect(fanPercent(10_000)).toBe(67);
    expect(fanPercent(100_000)).toBe(100);
    expect(fanPercent(5_000_000)).toBe(100);
  });

  it('writes money short enough for a tile', () => {
    expect(shortMoney(50)).toBe('50 CC');
    expect(shortMoney(950)).toBe('950 CC');
    expect(shortMoney(1_250)).toBe('1.3K CC');
    expect(shortMoney(14_500)).toBe('15K CC');
    expect(shortMoney(2_000_000)).toBe('2M CC');
    expect(shortCount(990)).toBe('990');
  });
});

describe('track towns', () => {
  it('places every track', async () => {
    const { TRACKS, TRACK_TOWNS } = await import('../src/data/tracks');
    for (const t of TRACKS) {
      expect(TRACK_TOWNS[t.id], t.id).toMatch(/^[A-Z][\w .]+, [A-Z]{2}$/);
    }
  });
});

describe('fan streaks on home and the results', () => {
  it('shows a hot streak from 3 and a wreck run from 2', () => {
    expect(streakLabel(2)).toBeNull();
    expect(streakLabel(3)).toEqual({ text: 'Hot streak 3', hot: true });
    expect(streakLabel(-1)).toBeNull();
    expect(streakLabel(-2)).toEqual({ text: 'Wreck run 2', hot: false });
    expect(streakNote(4, 60)).toBe('hot streak of 4, +60');
    expect(streakNote(-3, 300)).toBe('3 wrecks in a row, −300');
    expect(streakNote(1, 0)).toBeNull();
  });
});
