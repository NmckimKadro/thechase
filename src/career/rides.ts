/**
 * Ride offers at season end: teams in the next series up make offers when the
 * season went well enough. The better the season, the better the teams that
 * call. Taking one moves the career to that series and team (the team's shop
 * levels come with the ride; your money and ratings go with you).
 */
import { nextSeries } from '../data/ladder';
import { PLAYER } from '../data/roster';
import { teamRating, type Facilities, type Series } from '../data/tour';
import { createRng, nextFloat } from '../sim';
import { appeal, type FanState } from './fans';
import { pointsPosition, standings, type Season } from './season';

export interface RideOffer {
  seriesId: string;
  seriesName: string;
  teamId: string;
  teamName: string;
  facilities: Facilities;
  /** Paid when you sign. */
  bonus: number;
}

export const RIDES = {
  /** A season scores 0 to about 1.5; offers need at least this much. */
  minScore: 0.75,
  /** Weights: points finish (1 for the title, 0 for last), wins, top 5s, sponsor appeal. */
  finish: 0.7,
  perWin: 0.08,
  perTop5: 0.02,
  appeal: 0.3,
  /** At most this many offers a season. */
  maxOffers: 3,
  /** Signing bonus per tier of the new series. */
  bonusPerTier: 15_000,
} as const;

/** How good the season looked to teams up the ladder. */
export function seasonScore(series: Series, season: Season, fans: FanState, stars: number): number {
  const pos = pointsPosition(season, PLAYER.number);
  const me = standings(season).find((s) => s.num === PLAYER.number);
  if (pos <= 0 || !me) return 0;
  const finish = 1 - (pos - 1) / Math.max(1, series.fieldSize - 1);
  return (
    RIDES.finish * finish +
    RIDES.perWin * me.wins +
    RIDES.perTop5 * me.top5 +
    RIDES.appeal * appeal(fans, stars)
  );
}

/**
 * Offers from the next series for a finished season, best team first. A
 * strong season hears from the top teams; a season just over the line hears
 * from the back of the field. None at the top of the ladder.
 */
export function rideOffers(
  series: Series,
  season: Season,
  fans: FanState,
  stars: number,
  seed: number,
): RideOffer[] {
  const up = nextSeries(series);
  if (!up) return [];
  const score = seasonScore(series, season, fans, stars);
  if (score < RIDES.minScore) return [];
  const teams = [...up.teams].sort((a, b) => teamRating(b) - teamRating(a));
  // Where in the team list the calls start: 0 is the best team.
  const reach = Math.min(1, (score - RIDES.minScore) / (1.3 - RIDES.minScore));
  const start = Math.round((1 - reach) * Math.max(0, teams.length - RIDES.maxOffers));
  const rng = createRng((seed ^ (season.year * 2654435761)) >>> 0);
  const count = 1 + Math.floor(reach * (RIDES.maxOffers - 1) + nextFloat(rng) * 0.99);
  return teams.slice(start, start + Math.min(RIDES.maxOffers, count)).map((t) => ({
    seriesId: up.id,
    seriesName: up.name,
    teamId: t.id,
    teamName: t.name,
    facilities: { ...t.facilities },
    bonus: RIDES.bonusPerTier * up.tier,
  }));
}
