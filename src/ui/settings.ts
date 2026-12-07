/**
 * The Settings screen's words and rows: the career's race options, the restart
 * warning and the device toggles. Pure, so it's unit tested; the DOM is in
 * `src/game/settings-view.ts`.
 */
import { raceSetup, seriesOf, type Career } from '../career/career';
import { fullName } from '../career/identity';
import { money } from '../data/purse';
import { lapsFor, RACE_LENGTHS, RACE_MINUTES, type RaceLength } from '../data/race-length';
import type { Difficulty } from '../sim';

export const DIFFICULTY_CHOICES: readonly { id: Difficulty; label: string; about: string }[] = [
  { id: 'rookie', label: 'Rookie', about: 'Room to learn. No cautions, and contact barely hurts.' },
  { id: 'pro', label: 'Pro', about: 'Cautions come out, and damage slows the car.' },
  {
    id: 'legend',
    label: 'Legend',
    about: 'Drivers block and hold grudges, tires fall off, and a big hit ends your race.',
  },
];

export const LENGTH_CHOICES: readonly { id: RaceLength; label: string }[] = RACE_LENGTHS.map(
  (id) => ({ id, label: `${RACE_MINUTES[id]} min` }),
);

export function difficultyAbout(d: Difficulty): string {
  return DIFFICULTY_CHOICES.find((c) => c.id === d)?.about ?? '';
}

/** What the race length means for the career's next race, or for any race before one. */
export function lengthLine(career: Career | null, length: RaceLength): string {
  const setup = career ? raceSetup(career) : null;
  if (!setup) return `About ${RACE_MINUTES[length]} minutes a race. Laps depend on the track.`;
  const name = setup.track.name.replace(/ (Motor |International )?Speedway$/, '');
  return `Next race: ${lapsFor(setup.track, length)} laps at ${name}, about ${RACE_MINUTES[length]} minutes.`;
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

export type ToggleKey =
  'sound' | 'haptics' | 'leftHanded' | 'reducedMotion' | 'colorBlind' | 'largeText';

export interface ToggleRow {
  key: ToggleKey;
  label: string;
  about: string;
}

/** The device toggles, grouped the way the screen shows them. */
export const TOGGLE_GROUPS: readonly { title: string; rows: readonly ToggleRow[] }[] = [
  {
    title: 'Sound and feel',
    rows: [
      { key: 'sound', label: 'Sound', about: 'Engine, crowd and spotter calls.' },
      { key: 'haptics', label: 'Vibration', about: 'On contact, at the green and the flag.' },
    ],
  },
  {
    title: 'Controls and display',
    rows: [
      { key: 'leftHanded', label: 'Left-handed', about: 'Gas and Brake on the left.' },
      { key: 'reducedMotion', label: 'Reduced motion', about: 'No camera roll or shake.' },
      {
        key: 'colorBlind',
        label: 'Color-blind spotter',
        about: 'Yellow and blue, not red and green.',
      },
      { key: 'largeText', label: 'Larger text', about: 'Bigger labels, tips and menus.' },
    ],
  },
];
