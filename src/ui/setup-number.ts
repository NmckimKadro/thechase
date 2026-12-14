/**
 * Words for the setup number page (Legend careers, career/setup-number.ts):
 * what the crew calls out, what narrows it, and the last run here. Pure.
 */
import type { SetupNumberView } from '../career/career';

/** The crew chief's call for this race. */
export function crewCall(v: SetupNumberView, chiefFirst: string): string {
  if (v.known !== null) return `${chiefFirst}: we found it here. It's ${v.known}.`;
  return `${chiefFirst}: it's somewhere between ${v.lo} and ${v.hi}.`;
}

/** The last race here, or a first-visit line. */
export function lastLine(v: SetupNumberView): string {
  if (v.known !== null) return 'Hit it once and it stays found.';
  if (!v.last) return 'First race here in this series. Hit the number to keep it.';
  return `Last time here: ${v.last.guess}, ${v.last.words.toLowerCase()}.`;
}

/** A step for the guess buttons: how far each moves it. */
export const GUESS_STEPS: readonly number[] = [-10, -1, 1, 10];

/** The guess moved by `by`, kept on the series' numbers. */
export function stepGuess(v: SetupNumberView, by: number): number {
  return Math.max(0, Math.min(v.range, v.guess + by));
}

/** Where a number sits along the bar, 0 to 100. */
export function barPct(n: number, range: number): number {
  return range <= 0 ? 0 : Math.max(0, Math.min(100, (n / range) * 100));
}

/** What the crew's range comes from, for the left panel. */
export function narrowRows(o: {
  chiefStars: number;
  specialist: boolean;
  specialtyName: string;
  team: number;
  driver: number;
}): { label: string; value: string }[] {
  const stars = Number.isInteger(o.chiefStars) ? `${o.chiefStars}` : o.chiefStars.toFixed(1);
  return [
    { label: 'Crew chief', value: `${stars} stars` },
    {
      label: 'Specialty',
      value: o.specialist ? `${o.specialtyName}: dialed in` : `${o.specialtyName}: no help`,
    },
    { label: 'Team shops', value: `Level ${o.team.toFixed(1).replace(/\.0$/, '')}` },
    { label: 'Your rating here', value: `${Math.round(o.driver)}` },
  ];
}
