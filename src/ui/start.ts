/**
 * The start screen (`#start`), the first thing the game shows, like Retro
 * Bowl's save screen but with two choices: Career and Quick race. This is the
 * pure part: the words on the two cards.
 */
import { playerTeam, seriesOf, type Career } from '../career/career';
import { seasonOver } from '../career/season';

export interface StartCard {
  /** The small label over the card. */
  label: string;
  /** The big line: your name, or what the choice is. */
  title: string;
  lines: string[];
  /** The button's words. */
  action: string;
}

export function careerCard(career: Career | null): StartCard {
  if (!career) {
    return {
      label: 'Career',
      title: 'New career',
      lines: [
        'Start on a small team in the Regional Tour.',
        'Race your way up to the Premier Series.',
      ],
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
      `${playerTeam(career).name}, ${series.name}`,
      seasonOver(series, career.season)
        ? `Season ${career.year} complete`
        : `Season ${career.year}, round ${done + 1} of ${series.schedule.length}`,
    ],
    action: 'Continue',
  };
}

export const QUICK_CARD: StartCard = {
  label: 'Quick race',
  title: 'One race',
  lines: ['Pick the track, length, field and difficulty.', 'Nothing counts toward your career.'],
  action: 'Race',
};
