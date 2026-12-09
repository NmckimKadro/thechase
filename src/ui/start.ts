/**
 * The start screen (`#start`), the first thing the game shows, like Retro
 * Bowl's save screen but with two choices: Career and Quick race. This is the
 * pure part: the words on the two cards.
 */
import { playerTeam, seriesOf, type Career } from '../career/career';
import { seasonOver } from '../career/season';
import { seriesShort } from './schedule';

export interface StartCard {
  /** The small label over the card. */
  label: string;
  /** The big line: your name, or what the choice is. */
  title: string;
  lines: string[];
  /** The button's words. */
  action: string;
  /** One short line for the stacked card on the start screen. */
  short?: string;
}

export function careerCard(career: Career | null): StartCard {
  if (!career) {
    return {
      label: 'Career',
      title: 'New career',
      lines: ['Start on a small Regional Tour team.', 'Race your way up to Premier.'],
      action: 'Start',
    };
  }
  const series = seriesOf(career);
  const done = career.season.results.length;
  const name = `${career.name.first} ${career.name.last}`.trim();
  return {
    label: 'Career',
    title: name || 'Your career',
    lines: [
      playerTeam(career).name,
      seasonOver(series, career.season)
        ? `${series.name}, season ${career.year} done`
        : `${series.name}, round ${done + 1} of ${series.schedule.length}`,
    ],
    action: 'Continue',
    short: seasonOver(series, career.season)
      ? `Season ${career.year} done, ${seriesShort(series)}`
      : `Round ${done + 1} of ${series.schedule.length}, ${seriesShort(series)}`,
  };
}

export const QUICK_CARD: StartCard = {
  label: 'Quick race',
  title: 'One race',
  lines: ['Any track, length and field.', 'Not part of your career.'],
  action: 'Race',
};
