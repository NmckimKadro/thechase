/**
 * Words for tight or loose (Legend careers, career/balance.ts): the Setup
 * page's crew call, weather and notebook, and the results line. Pure.
 */
import { feelWords, settingText, weatherWords, type BalanceNote } from '../career/balance';
import type { BalanceView, RaceReport } from '../career/career';

/** The crew chief's suggestion for this race. */
export function crewLine(v: BalanceView, chiefFirst: string): string {
  const { at, lo, hi } = v.crew;
  const range = lo === hi ? '' : ` Somewhere ${settingText(lo)} to ${settingText(hi)}.`;
  return `${chiefFirst}: I'd start at ${settingText(at)}.${range}`;
}

/** The weekend's weather and whether the crew allowed for it. */
export function weatherLine(v: BalanceView): string {
  if (v.weather === 0) return `${v.sky}: no change from the weather.`;
  const allowed = v.crew.weather ? ' The crew allowed for it.' : ' The crew didn’t allow for it.';
  return `${v.sky}: ${v.effect}.${allowed}`;
}

/** The last race here, from the crew's notebook. */
export function lastLine(v: BalanceView): string {
  const n = v.last;
  if (!n) return 'First race here in this series.';
  return notebookLine(n);
}

export function notebookLine(n: BalanceNote): string {
  const sky = weatherWords(n.weather).sky.toLowerCase();
  const ran =
    n.start === n.end
      ? `ran ${settingText(n.end)}`
      : `started ${settingText(n.start)}, finished ${settingText(n.end)}`;
  return `Last time here (${sky}): ${ran}, ${feelWords(n.feel)}.`;
}

/** How the setting works, under the picker. */
export const HOW_IT_WORKS =
  'Too tight and the car pushes up in the middle of the turns. Too loose and it steps out off them. The crew radios how it feels after lap 2, and under each caution you can change it 2 rounds.';

/** The setting moved by `by`, kept on the knob. */
export function stepPick(v: BalanceView, by: number): number {
  return Math.max(-v.max, Math.min(v.max, v.pick + by));
}

/** Where a setting sits along the bar, 0 to 100. */
export function barPct(n: number, max: number): number {
  return max <= 0 ? 50 : Math.max(0, Math.min(100, ((n + max) / (2 * max)) * 100));
}

/** The results line. */
export function balanceNote(b: NonNullable<RaceReport['balance']>): string {
  const ran =
    b.start === b.end
      ? `Setup ${settingText(b.end)}`
      : `Setup ${settingText(b.start)} to ${settingText(b.end)}`;
  return b.feel === 0
    ? `${ran}: dialed in at the flag.`
    : `${ran}: ${feelWords(b.feel)} at the flag.`;
}

/** The radio read in words, for the Setup page. */
export function readLine(read: 0 | 1 | 2): string {
  return (
    ['Rough: tight or loose only', 'Fair: how much, in words', 'Sharp: the rounds'][read] ?? ''
  );
}
