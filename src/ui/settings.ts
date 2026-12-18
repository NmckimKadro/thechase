/**
 * The Settings screen's words and rows: the career's race options, the restart
 * warning and the device toggles. Pure, so it's unit tested; the DOM is in
 * `src/game/settings-view.ts`.
 */
import { raceSetup, seriesOf, type Career } from '../career/career';
import { fullName } from '../career/identity';
import { money } from '../data/purse';
import { lapsFor, RACE_LENGTH_NAMES, RACE_LENGTHS, type RaceLength } from '../data/race-length';
import type { Difficulty } from '../sim';

export const DIFFICULTY_CHOICES: readonly { id: Difficulty; label: string; about: string }[] = [
  { id: 'rookie', label: 'Rookie', about: 'Room to learn. No cautions, and contact barely hurts.' },
  { id: 'pro', label: 'Pro', about: 'Cautions come out, and damage slows the car.' },
  {
    id: 'legend',
    label: 'Legend',
    about: 'Drivers block and hold grudges, and a big hit ends your race.',
  },
];

export const LENGTH_CHOICES: readonly { id: RaceLength; label: string }[] = RACE_LENGTHS.map(
  (id) => ({ id, label: RACE_LENGTH_NAMES[id] }),
);

export function difficultyAbout(d: Difficulty): string {
  return DIFFICULTY_CHOICES.find((c) => c.id === d)?.about ?? '';
}

/** What the race length means for the career's next race, or for any race before one. */
export function lengthLine(career: Career | null, length: RaceLength): string {
  const setup = career ? raceSetup(career) : null;
  if (!setup) return `${RACE_LENGTH_NAMES[length]} races. Laps depend on the track.`;
  const name = setup.track.name.replace(/ (Motor |International )?Speedway$/, '');
  return `Next race: ${lapsFor(setup.track, length)} laps at ${name}.`;
}

/** The career panel's line under its title. */
export function careerLine(career: Career | null): string {
  if (!career) return 'No career yet. A new one starts on these.';
  const series = seriesOf(career);
  return `${fullName(career.name)}, season ${career.year} in the ${series.name}. Changes count from the next race.`;
}

/** The warning before a restart: what goes, in plain words. */
export function restartWarning(career: Career): { title: string; body: string } {
  const seasons = career.year;
  const wins = career.totals.wins;
  const lost = [
    `${seasons} ${seasons === 1 ? 'season' : 'seasons'}`,
    `${wins} ${wins === 1 ? 'win' : 'wins'}`,
    `${money(career.money)} in the bank`,
  ];
  return {
    title: 'Restart your career?',
    body: `${fullName(career.name)}'s career is deleted: ${lost[0]}, ${lost[1]} and ${lost[2]}. This can't be undone.`,
  };
}

export type ToggleKey = 'sound' | 'haptics' | 'reducedMotion' | 'largeText';

export interface ToggleRow {
  key: ToggleKey;
  label: string;
  about: string;
}

/** The device toggles, grouped the way the screen shows them. */
export const TOGGLE_GROUPS: readonly { title: string; rows: readonly ToggleRow[] }[] = [
  {
    title: 'Sound',
    rows: [
      { key: 'sound', label: 'Sound', about: 'Engines, wind and the crowd.' },
      { key: 'haptics', label: 'Vibration', about: 'On contact.' },
    ],
  },
  {
    title: 'Display',
    rows: [
      { key: 'reducedMotion', label: 'Reduced motion', about: 'Menus without slides and pulses.' },
      { key: 'largeText', label: 'Larger text', about: 'Bigger labels, tips and menus.' },
    ],
  },
];

/** The race controls, for the Controls page. */
export function controlLines(): readonly { what: string; how: string }[] {
  return [
    { what: 'Steer', how: 'Slide your left thumb left and right. Keys: arrows or A and D.' },
    { what: 'Gas', how: 'The pad at the far right. Key: Up or W.' },
    { what: 'Brake', how: 'The pad beside Gas. Keys: Space or S.' },
  ];
}
