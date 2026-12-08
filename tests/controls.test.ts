import { describe, expect, it } from 'vitest';
import { createRace, step, setBrake, setPush, type RaceState } from '../src/sim';
import {
  autoGas,
  autoGasStart,
  CONTROL_CHOICES,
  controlLines,
  readControls,
  swipeLane,
  SWIPE_PX,
} from '../src/ui/controls';
import { loadSettings, SETTINGS_KEY } from '../src/game/settings';

function store(data: Record<string, string>) {
  return { getItem: (k: string) => data[k] ?? null, setItem: () => {} };
}

describe('control schemes', () => {
  it('reads a picked scheme, and otherwise starts on Brake only', () => {
    expect(readControls('classic')).toBe('classic');
    expect(readControls('pedals')).toBe('pedals');
    expect(readControls('turbo')).toBe('brake');
    const picked = '{"controls":"classic","controlsPicked":true}';
    expect(loadSettings(store({ [SETTINGS_KEY]: picked })).controls).toBe('classic');
    // An older save stored Classic without anyone picking it: Brake only now.
    expect(loadSettings(store({ [SETTINGS_KEY]: '{"controls":"classic"}' })).controls).toBe(
      'brake',
    );
    expect(loadSettings(store({})).controls).toBe('brake');
  });

  it('describes every scheme', () => {
    for (const c of CONTROL_CHOICES) expect(controlLines(c.id).length).toBeGreaterThan(1);
  });

  it('turns sideways drags into lane changes', () => {
    expect(swipeLane(SWIPE_PX, 0)).toBe(1);
    expect(swipeLane(-SWIPE_PX - 5, 4)).toBe(-1);
    expect(swipeLane(SWIPE_PX - 1, 0)).toBe(0);
    // Mostly up or down: not a lane change.
    expect(swipeLane(SWIPE_PX + 2, 60)).toBe(0);
  });
});

/** Run a race with the Brake only scheme: `brakeAt(tick)` says if Brake is held. */
function brakeOnly(race: RaceState, ticks: number, brakeAt: (t: number) => boolean) {
  const s = autoGasStart();
  let held = false;
  for (let t = 0; t < ticks; t++) {
    const down = brakeAt(t);
    const letGo = held && !down;
    held = down;
    setBrake(race, down);
    setPush(race, autoGas(s, race, down, letGo));
    step(race);
  }
}

describe('Brake only', () => {
  const setup = { seed: 7, difficulty: 'rookie' as const, fieldSize: 10, laps: 3, playerSlot: 6 };

  it('launches perfectly when Brake is let go at the green', () => {
    const race = createRace(setup);
    // Countdown is 3 s (180 ticks): hold Brake, let go a moment before green.
    const events: string[] = [];
    const s = autoGasStart();
    let held = false;
    for (let t = 0; t < 240; t++) {
      const down = t < 175;
      const letGo = held && !down;
      held = down;
      setBrake(race, down);
      setPush(race, autoGas(s, race, down, letGo));
      step(race);
      for (const e of race.events) if (e.type === 'launch') events.push(e.result);
      race.events = [];
    }
    expect(events).toEqual(['perfect']);
    expect(race.push).toBe(true);
  });

  it('goes flat out by itself if Brake is never touched', () => {
    const race = createRace(setup);
    brakeOnly(race, 400, () => false);
    expect(race.phase).toBe('race');
    expect(race.push).toBe(true);
  });

  it('lifts off the gas while Brake is held', () => {
    const race = createRace(setup);
    brakeOnly(race, 400, (t) => t > 350);
    expect(race.push).toBe(false);
    expect(race.brake).toBe(true);
  });
});
