/**
 * Control schemes for the race (Nolan, 2026-12-08: try two new ones against
 * today's, switchable in Settings). Pure, so it's unit tested; game.ts wires
 * the buttons and swipes.
 *
 * - `classic`: lane buttons on the left, Brake and Gas on the right.
 * - `pedals`: Brake under the left thumb, Gas under the right; swipe anywhere,
 *   or slide a held pedal sideways, to change lanes.
 * - `brake`: no Gas, like Draftmasters. The car runs flat out unless Brake is
 *   held. Hold Brake on the countdown and let go at the green for the launch.
 *   Lanes by swipe or the lane buttons.
 *
 * None of this touches the sim: every scheme drives it through the same
 * `setPush`, `setBrake` and `shiftLane`, so replays and balance are unchanged.
 */

export const CONTROL_SCHEMES = ['classic', 'pedals', 'brake'] as const;
export type ControlScheme = (typeof CONTROL_SCHEMES)[number];

export const CONTROL_CHOICES: readonly { id: ControlScheme; label: string; about: string }[] = [
  {
    id: 'classic',
    label: 'Classic',
    about: 'Lane buttons on the left. Brake and Gas on the right.',
  },
  {
    id: 'pedals',
    label: 'Two pedals',
    about:
      'Brake on the left, Gas on the right. Swipe, or slide a pedal sideways, to change lanes.',
  },
  {
    id: 'brake',
    label: 'Brake only',
    about:
      'Always flat out. Brake for the turns, swipe for lanes. Hold Brake on the countdown, let go at the green.',
  },
];

export function controlAbout(c: ControlScheme): string {
  return CONTROL_CHOICES.find((o) => o.id === c)?.about ?? '';
}

export function readControls(v: unknown): ControlScheme {
  return CONTROL_SCHEMES.find((c) => c === v) ?? 'classic';
}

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

/** How each scheme drives, one line per thumb, for the Settings page. */
export function controlLines(c: ControlScheme): readonly { what: string; how: string }[] {
  switch (c) {
    case 'classic':
      return [
        { what: 'Left thumb', how: 'Tap Low or High to change lanes.' },
        { what: 'Right thumb', how: 'Hold Gas to go, hold Brake before the turns.' },
      ];
    case 'pedals':
      return [
        { what: 'Left thumb', how: 'Hold Brake before the turns.' },
        { what: 'Right thumb', how: 'Hold Gas to go.' },
        {
          what: 'Lanes',
          how: 'Swipe right to move up, left to come down. A held pedal can slide too.',
        },
      ];
    case 'brake':
      return [
        { what: 'Speed', how: 'The car is always flat out.' },
        { what: 'Right thumb', how: 'Hold Brake before the turns. Let go at the green to launch.' },
        { what: 'Lanes', how: 'Swipe right to move up, left to come down, or tap Low and High.' },
      ];
  }
}
