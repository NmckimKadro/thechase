/** Words for the results screen. Pure, so it can be tested. */

/**
 * The results headline, from the finish, the start and the field (Dec 16, the playtest
 * critic: 8th from 18th in a 24-car field said "Rough one.").
 */
export function finishLine(position: number, start = position, field = 20): string {
  if (position === 1) return 'Checkered flag. You won it.';
  if (position <= 3) return 'Podium finish.';
  if (position <= 5) return 'Top five.';
  const gained = start - position;
  const share = (position - 1) / Math.max(1, field - 1);
  if (position <= 10 && gained >= 3) return `Top ten, up ${gained} from ${ordinal(start)}.`;
  if (position <= 10) return 'Top ten.';
  if (gained >= 5) return `Up ${gained} spots from ${ordinal(start)}.`;
  if (share <= 0.5) return gained >= 0 ? 'A solid run.' : 'Dropped back, still mid-pack.';
  if (gained >= 0) return 'Held your ground.';
  return 'Rough one.';
}

function ordinal(n: number): string {
  const sfx = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${sfx}`;
}
