/**
 * The race controls: Brake only, like Draftmasters (Nolan, Dec 9: the one
 * scheme; Classic and Two pedals were removed). The car runs flat out unless
 * Brake is held; hold Brake on the countdown and let go at the green for the
 * launch. Lanes by swipe or the lane buttons. Pure, so it's unit tested;
 * game.ts wires the buttons and swipes through `setPush`, `setBrake` and
 * `shiftLane`, so replays and balance don't depend on it.
 */

/** Sideways travel, in CSS pixels, that counts as a lane swipe. */
export const SWIPE_PX = 32;

/**
 * A lane change from a drag so far: +1 (up a lane, to the right), -1 (down,
 * to the left) or 0. Mostly-vertical drags don't count.
 */
export function swipeLane(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return 0;
  return dx > 0 ? 1 : -1;
}

/** What the Brake only scheme needs to know each tick. */
export interface AutoGasState {
  /** Ready to run flat out: Brake was let go since the last start or caution, or the launch window passed. */
  armed: boolean;
  /** The race's caution flag on the last tick, to spot a new one. */
  caution: boolean;
}

export function autoGasStart(): AutoGasState {
  return { armed: false, caution: false };
}

/**
 * The Brake only scheme's gas for this tick. Lined up for a start or restart
 * the car waits for Brake to be let go (that's the launch); if it never was,
 * it goes once the launch window has passed, with no boost. After that Gas is
 * held whenever Brake isn't.
 */
export function autoGas(
  s: AutoGasState,
  race: { phase: string; caution: unknown; launched: boolean },
  brakeHeld: boolean,
  brakeReleased: boolean,
): boolean {
  const caution = !!race.caution;
  if (caution && !s.caution) s.armed = false;
  s.caution = caution;
  if (brakeReleased) s.armed = true;
  if (race.phase === 'race' && !caution && race.launched) s.armed = true;
  return s.armed && !brakeHeld;
}

/** How the car drives, one line each, for the Settings page. */
export function controlLines(): readonly { what: string; how: string }[] {
  return [
    { what: 'Speed', how: 'Always flat out. Swoop down a lane into each turn.' },
    { what: 'Brake', how: 'Tap to lift, hold to brake. Let go at the green.' },
    { what: 'Lanes', how: 'Swipe right to move up, left to come down.' },
  ];
}
