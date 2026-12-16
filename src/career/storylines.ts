/**
 * Storylines: what's going on in your series this week, read from the season
 * so far (who won, who's hot, who's slumping, the points race, your rival and
 * your teammate), and the drivers to watch at the next race. Pure: no DOM, no
 * randomness beyond what the career already holds.
 */
import type { TrackKind } from '../sim';
import { driverIn } from '../data/ladder';
import { PLAYER } from '../data/roster';
import { raceTrack, seriesDrivers, type Series } from '../data/tour';
import { playerTeam, seriesOf, carTeam, type Career } from './career';
import { knackFor } from './schedule';
import { nextRace, standings } from './season';
import { announced, type Move } from './silly-season';
import { KIND_ORDER, moveNews, numberNow, touches } from './silly-news';

export interface Story {
  /** The driver it's about (a car number), or null for one about you. */
  num: string | null;
  title: string;
  text: string;
}

export interface Watch {
  num: string;
  /** Why to watch them, in a few words. */
  why: string;
}

const KIND_WORDS: Record<TrackKind, string> = {
  short: 'short tracks',
  intermediate: 'intermediates',
  superspeedway: 'superspeedways',
};

function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

function last(series: Series, num: string): string {
  return driverIn(series, num)?.last ?? `#${num}`;
}

/** Finishes by round for a car number, 0 where it didn't start. */
function finishes(results: { order: string[] }[], num: string): number[] {
  return results.map((r) => r.order.indexOf(num) + 1);
}

/** Top 5s in a row, counting back from the last race. */
function streakOf(f: number[]): number {
  let n = 0;
  for (let i = f.length - 1; i >= 0; i--) {
    const v = f[i] ?? 0;
    if (v > 0 && v <= 5) n++;
    else break;
  }
  return n;
}

/** This week's headlines in your series, most newsworthy first (at most `max`). */
export function storylines(career: Career, max = 4): Story[] {
  const series = seriesOf(career);
  const res = career.season.results;
  const out: Story[] = [];
  const drivers = seriesDrivers(series);
  if (res.length === 0) {
    // Preseason: the favorite and a rookie to watch.
    const fav = [...drivers].sort((a, b) => b.rating - a.rating)[0];
    if (fav)
      out.push({
        num: fav.number,
        title: `${fav.last} is the favorite`,
        text: `The top rated driver in the series. Everyone else is chasing that car.`,
      });
    // The off-season's moves into the series: new faces in cars you know.
    const kinds = new Set<string>();
    for (const m of offSeason(career, series.id)) {
      if (kinds.size >= 2) break;
      if (kinds.has(m.kind)) continue;
      kinds.add(m.kind);
      out.push({ num: m.to?.num ?? null, ...moveNews(m, true) });
    }
    const rook = drivers
      .filter((d) => d.style === 'rookie' && d !== fav)
      .sort((a, b) => b.rating - a.rating)[0];
    if (rook)
      out.push({
        num: rook.number,
        title: `Rookie to watch: ${rook.last}`,
        text: `Fast but raw. Expect some speed and some mistakes.`,
      });
    return out.slice(0, max);
  }
  const lastRound = res[res.length - 1];
  const lastRace = series.schedule.find((r) => r.round === lastRound?.round);
  const table = standings(career.season);
  // The last race's winner.
  const winner = lastRound?.order[0];
  if (winner === PLAYER.number && lastRace) {
    const second = lastRound?.order[1];
    out.push({
      num: null,
      title: `You won the ${lastRace.name}`,
      text: second ? `${last(series, second)} had to settle for second.` : 'Victory lane is yours.',
    });
  } else if (winner) {
    const wins = table.find((s) => s.num === winner)?.wins ?? 1;
    out.push({
      num: winner,
      title: `${last(series, winner)} wins${lastRace ? ` the ${lastRace.name}` : ''}`,
      text: wins > 1 ? `Win number ${wins} this season.` : `A first win of the season.`,
    });
  }
  // The silly season: the newest move announced that touches the series.
  const news = announced(career).filter((m) => touches(m, series.id))[0];
  if (news) out.push({ num: numberNow(news, series.id), ...moveNews(news) });
  // The hottest driver: the longest run of top 5s (three or more).
  const hot = drivers
    .map((d) => ({ num: d.number, run: streakOf(finishes(res, d.number)) }))
    .filter((d) => d.run >= 3 && d.num !== winner)
    .sort((a, b) => b.run - a.run)[0];
  if (hot)
    out.push({
      num: hot.num,
      title: `${last(series, hot.num)} is on a tear`,
      text: `${hot.run} top 5s in a row.`,
    });
  // A surprise: a driver from the bottom half by stars in the top 5 last time.
  const sorted = [...drivers].sort((a, b) => b.rating - a.rating);
  const low = sorted[Math.floor(sorted.length / 2)];
  const surprise = (lastRound?.order ?? [])
    .slice(1, 5)
    .find(
      (num) => num !== PLAYER.number && low && (driverIn(series, num)?.rating ?? 9) < low.rating,
    );
  if (surprise) {
    const at = (lastRound?.order.indexOf(surprise) ?? 0) + 1;
    out.push({
      num: surprise,
      title: `${last(series, surprise)} turns heads`,
      text: `Not many saw ${ordinal(at)}${lastRace ? ` in the ${lastRace.name}` : ''} coming.`,
    });
  }
  // Your rival.
  const rival = career.fans.rivals[0];
  if (rival)
    out.push({
      num: rival.num,
      title: `${last(series, rival.num)} hasn't forgotten`,
      text: `Still sore about the contact. Expect no room for ${rival.races} more ${rival.races === 1 ? 'race' : 'races'}.`,
    });
  // The points race.
  const [lead, second] = table;
  if (lead && second && res.length >= 2) {
    const gap = lead.points - second.points;
    if (lead.num === PLAYER.number)
      out.push({
        num: null,
        title: `You lead the points`,
        text: `${last(series, second.num)} is ${gap} back.`,
      });
    else if (second.num === PLAYER.number)
      out.push({
        num: lead.num,
        title: `${last(series, lead.num)} leads you by ${gap}`,
        text: `Second in points and the leader is in sight.`,
      });
    else
      out.push({
        num: lead.num,
        title: `${last(series, lead.num)} leads the points`,
        text:
          gap <= 10
            ? `Only ${gap} ahead of ${last(series, second.num)}.`
            : `${gap} clear of ${last(series, second.num)}.`,
      });
  }
  // A good driver in a slump: one of the top quarter by stars, outside the
  // top half in each of the last three.
  if (res.length >= 3) {
    const bar = [...drivers].sort((a, b) => b.rating - a.rating)[Math.floor(drivers.length / 4)];
    const half = series.fieldSize / 2;
    const slump = drivers.find((d) => {
      if (!bar || d.rating < bar.rating) return false;
      const f = finishes(res, d.number).slice(-3);
      return f.length === 3 && f.every((v) => v > half);
    });
    if (slump) {
      const f = finishes(res, slump.number).slice(-3);
      out.push({
        num: slump.number,
        title: `What's wrong with ${slump.last}?`,
        text: `A front runner who's finished ${f.map(ordinal).join(', ')} in the last three.`,
      });
    }
  }
  // Your teammate.
  const mine = playerTeam(career).name;
  const mate = drivers.find((d) => carTeam(career, d.number, series)?.name === mine);
  if (mate) {
    let you = 0;
    let them = 0;
    for (const r of res) {
      const a = r.order.indexOf(PLAYER.number);
      const b = r.order.indexOf(mate.number);
      if (a < 0 || b < 0) continue;
      if (a < b) you++;
      else them++;
    }
    if (you + them > 0)
      out.push({
        num: mate.number,
        title: `Team bragging rights`,
        text:
          you === them
            ? `You and ${mate.last} are even at ${you} each.`
            : you > them
              ? `You lead your teammate ${mate.last} ${you} to ${them}.`
              : `Your teammate ${mate.last} leads you ${them} to ${you}.`,
      });
  }
  return out.slice(0, max);
}

/**
 * The moves made into this series since last season, the biggest first: your
 * team's, then the ones that shook it most, better teams first.
 */
export function offSeason(career: Career, seriesId: string): Move[] {
  const roster = career.roster;
  if (!roster || roster.year !== career.year) return [];
  const series = seriesOf(career);
  const mine = playerTeam(career).name;
  const order = series.teams.flatMap((t) => t.drivers);
  const rank = (m: Move) =>
    (m.to && carTeam(career, m.to.num, series)?.name === mine ? -100 : 0) +
    KIND_ORDER[m.kind] * 50 +
    (m.to ? order.indexOf(m.to.num) : 99);
  return roster.moves.filter((m) => m.to?.series === seriesId).sort((a, b) => rank(a) - rank(b));
}

/** Three drivers to watch at the next race, and why. */
export function driversToWatch(career: Career): Watch[] {
  const series = seriesOf(career);
  const res = career.season.results;
  const round = nextRace(series, career.season);
  const kind = round ? raceTrack(round).kind : null;
  const drivers = seriesDrivers(series);
  const out: Watch[] = [];
  const add = (num: string | undefined, why: string) => {
    if (num && num !== PLAYER.number && !out.some((w) => w.num === num)) out.push({ num, why });
  };
  const rival = career.fans.rivals[0];
  if (rival) add(rival.num, 'Your rival. No room given.');
  if (res.length > 0) {
    const table = standings(career.season);
    add(table[0]?.num, 'Points leader.');
    const hot = drivers
      .map((d) => ({ num: d.number, run: streakOf(finishes(res, d.number)) }))
      .filter((d) => d.run >= 2)
      .sort((a, b) => b.run - a.run)[0];
    if (hot) add(hot.num, `${hot.run} top 5s in a row.`);
  } else {
    add([...drivers].sort((a, b) => b.rating - a.rating)[0]?.number, 'The favorite.');
  }
  // The specialist: a good driver with the biggest knack for this kind of track.
  if (kind) {
    const median = [...drivers].sort((a, b) => b.rating - a.rating)[Math.floor(drivers.length / 2)];
    const pro = drivers
      .filter((d) => !median || d.rating >= median.rating)
      .map((d) => ({ num: d.number, k: knackFor(career.seed, series, d.number, kind) }))
      .sort((a, b) => b.k - a.k);
    for (const p of pro) {
      if (out.length >= 3) break;
      add(p.num, `Loves ${KIND_WORDS[kind]}.`);
      break;
    }
  }
  // Fill up with the car just ahead of you in the points.
  if (out.length < 3 && res.length > 0) {
    const table = standings(career.season);
    const me = table.findIndex((s) => s.num === PLAYER.number);
    if (me > 0) add(table[me - 1]?.num, 'Right ahead of you in points.');
    if (me >= 0) add(table[me + 1]?.num, 'Right behind you in points.');
  }
  return out.slice(0, 3);
}
