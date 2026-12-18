/**
 * Career saves for the fit audit (tools/fit-audit/audit.mjs): a brand new
 * career, one mid-season, one at the end of a season (team board), and a
 * long-name veteran in the Premier Series with every number large.
 * Run with: FIT_SAVES=/tmp/fit-saves npx vitest run tools/fit-audit
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import {
  careerOffers,
  careerSponsorOffers,
  closeSeason,
  finishRace,
  newCareer,
  raceSetup,
  signSponsor,
  seriesOf,
  type Career,
} from '../../src/career/career';
import { RATING_KEYS } from '../../src/career/driver';
import { runRace } from '../../src/chase/plan';

const OUT = process.env.FIT_SAVES ?? '';

function sponsor(c: Career): Career {
  if (c.sponsor) return c;
  const best = [...careerSponsorOffers(c)].sort((a, b) => b.bonus - a.bonus)[0];
  return best ? signSponsor(c, best) : c;
}

function race(c: Career): Career | null {
  const setup = raceSetup(c);
  if (!setup) return null;
  // Two laps is enough for the saves: the screens need results, not whole races.
  const result = runRace(setup.config, { laps: 2 }).result;
  // Interviews answered: the saves show the screens, not a waiting question.
  return { ...finishRace(c, result, setup.goal).career, interview: null };
}

/** Runs races until `left` remain in the season. */
function runTo(c: Career, left: number): Career {
  while (seriesOf(c).schedule.length - c.season.results.length > left) {
    const next = race(c);
    if (!next) return c;
    c = next;
  }
  return c;
}

function seriesLength(c: Career): number {
  return seriesOf(c).schedule.length;
}

describe.skipIf(!OUT)('fit audit saves', () => {
  it('writes saves', () => {
    mkdirSync(OUT, { recursive: true });
    const who = {
      name: { first: 'Maximiliano', last: 'Wolfeschlegel' },
      face: 7,
      teamId: '',
    };
    let c = newCareer(4242, 'legend', 'long', who);
    writeFileSync(`${OUT}/new-nosponsor.json`, JSON.stringify(c));
    c = sponsor(c);
    writeFileSync(`${OUT}/new.json`, JSON.stringify(c));
    c = runTo(c, seriesLength(c) - 5);
    writeFileSync(`${OUT}/mid.json`, JSON.stringify(c));
    const last = runTo(c, 1);
    writeFileSync(`${OUT}/lastrace.json`, JSON.stringify(last));
    c = runTo(last, 0);
    writeFileSync(`${OUT}/seasonover.json`, JSON.stringify(c));
    // Veteran: climb by taking the best offer each year.
    for (let y = 0; y < 5; y++) {
      const best = careerOffers(c).find((o) => o.state === 'wants') ?? null;
      c = closeSeason(c, best).career;
      c = sponsor(c);
      c = runTo(c, y === 4 ? seriesLength(c) - 6 : 0);
    }
    const stars = Object.fromEntries(RATING_KEYS.map((k) => [k, 96]));
    const vet: Career = {
      ...c,
      money: 987654,
      driver: { ...c.driver, ratings: stars as Career['driver']['ratings'] },
      fans: { ...c.fans, fans: 9876543 },
    };
    writeFileSync(`${OUT}/veteran.json`, JSON.stringify(vet));
    console.log('veteran series', vet.seriesId, 'year', vet.year, 'team', vet.team);
  }, 1_800_000);
});
