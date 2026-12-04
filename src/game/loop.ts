/**
 * Fixed-timestep loop. The screen can refresh at 60, 90 or 120 Hz, or stutter;
 * the sim always advances in whole 1/60 s ticks, so a race plays the same on
 * every device. Leftover time carries to the next frame, and `alpha` says how far
 * the renderer is between the last two ticks, for smooth drawing.
 */
export interface FixedStep {
  /** Seconds of real time not yet simulated. */
  carry: number;
}

export interface Advance {
  /** Ticks to run this frame. */
  steps: number;
  /** 0 to 1: how far between the previous tick and the latest one to draw. */
  alpha: number;
  /** True when the frame was too long and some time was dropped (tab switch, hitch). */
  dropped: boolean;
}

export function createFixedStep(): FixedStep {
  return { carry: 0 };
}

/**
 * Work out how many ticks of `dt` fit in `elapsed` seconds plus the carry.
 * At most `maxSteps` run per frame; time beyond that is dropped, so a long
 * pause doesn't fast-forward the race.
 */
export function advance(loop: FixedStep, elapsed: number, dt: number, maxSteps = 5): Advance {
  let carry = loop.carry + Math.max(0, elapsed);
  // Absorb float error, so 1/60 s of elapsed time is one tick, not zero.
  const eps = 1e-9;
  let steps = Math.floor(carry / dt + eps);
  let dropped = false;
  if (steps > maxSteps) {
    steps = maxSteps;
    carry = dt * maxSteps;
    dropped = true;
  }
  carry = Math.max(0, carry - steps * dt);
  loop.carry = carry;
  return { steps, alpha: Math.min(1, carry / dt), dropped };
}
