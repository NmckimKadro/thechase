/**
 * The career tour: tip boxes that walk a new career through home and the
 * career screens, like Retro Bowl's first-season tips. A pure list of steps;
 * `src/game/tour-view.ts` shows them over the screen and moves on when you tap
 * OK or the thing the tip points at.
 */
import type { HubTab } from './hub';

/** Where a step shows: home or one of the career screens. */
export type TourScreen = 'home' | HubTab;

export interface TourStep {
  screen: TourScreen;
  /** CSS selector for what the tip points at, or null for a tip in the middle. */
  target: string | null;
  text: string;
  /** 'ok': the tip has an OK button. 'tap': tap the target to go on. */
  next: 'ok' | 'tap';
}

export const CAREER_TOUR: readonly TourStep[] = [
  {
    screen: 'home',
    target: '.home-strip',
    text: 'This is home. The strip shows your last race, your next one and where you start. Tap it for the whole schedule.',
    next: 'ok',
  },
  {
    screen: 'home',
    target: '.btn[data-tile="garage"]',
    text: "Let's look at your team. Tap Garage.",
    next: 'tap',
  },
  {
    screen: 'garage',
    target: '.hub-panel[data-panel="car"]',
    text: "You, and your car in your sponsor's paint. The team's shops and your crew chief are a tap away, in the Front office.",
    next: 'ok',
  },
  {
    screen: 'garage',
    target: '.hub-panel[data-panel="driver"]',
    text: 'Your ratings run 0 to 100 and set your stars. They grow when you race well and slip after a bad season.',
    next: 'ok',
  },
  {
    screen: 'garage',
    target: '.hub-go',
    text: 'Tap Shops and crew chief.',
    next: 'tap',
  },
  {
    screen: 'office',
    target: null,
    text: 'The Front office is where Chase Cash goes. Engine is top speed, Chassis the turns, Body less damage. Leave the team and it pays back part of what you bought.',
    next: 'ok',
  },
  {
    screen: 'office',
    target: '.hub-home',
    text: 'Tap the back arrow, bottom left, to go home.',
    next: 'tap',
  },
  {
    screen: 'home',
    target: '[data-tile="deals"]',
    text: 'Sponsors pay only when you meet the goal you pick before each race: Easy, Regular or Hard. Tap your sponsor.',
    next: 'tap',
  },
  {
    screen: 'deals',
    target: '.goal-pick',
    text: 'Pick the goal here. Harder pays more. Before the first race of each season you can switch sponsors.',
    next: 'ok',
  },
  {
    screen: 'deals',
    target: '.hub-home',
    text: 'Tap the back arrow.',
    next: 'tap',
  },
  {
    screen: 'home',
    target: '[data-tile="standings"]',
    text: 'Standings has the points. Record keeps your wins and trophies. Win the title, or race well enough, and bigger teams call.',
    next: 'ok',
  },
  {
    screen: 'home',
    target: '.btn.race',
    text: 'When you are ready, tap Race. You can set up the car, then tap Race again to go. Good luck.',
    next: 'tap',
  },
];

/** "Tip 3 of 10" */
export function tourProgress(step: number): string {
  return `Tip ${step + 1} of ${CAREER_TOUR.length}`;
}
