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
    target: '.home-hero',
    text: 'This is home. Your next race is here: the track, where you start and what your sponsor wants from you.',
    next: 'ok',
  },
  {
    screen: 'home',
    target: '.tile[data-tile="garage"]',
    text: "Let's look at your team. Tap Garage.",
    next: 'tap',
  },
  {
    screen: 'garage',
    target: '.hub-panel[data-panel="shops"]',
    text: 'Your shops build the car. Upgrades cost money, and every level above 5 costs money each race too.',
    next: 'ok',
  },
  {
    screen: 'garage',
    target: '.hub-panel[data-panel="driver"]',
    text: 'Your star ratings grow when you race well and slip after a bad season. Pick your car number here too.',
    next: 'ok',
  },
  {
    screen: 'garage',
    target: '.hub-home',
    text: 'Tap Home to go back.',
    next: 'tap',
  },
  {
    screen: 'home',
    target: '.tile[data-tile="deals"]',
    text: 'Sponsors pay you every race, plus a bonus when you meet their goal. Tap Sponsor.',
    next: 'tap',
  },
  {
    screen: 'deals',
    target: null,
    text: 'Deals and crew chiefs open before the first race of each season only. Sign the sponsor you like, and hire a chief if you can pay one.',
    next: 'ok',
  },
  {
    screen: 'deals',
    target: '.hub-home',
    text: 'Tap Home.',
    next: 'tap',
  },
  {
    screen: 'home',
    target: '.tile[data-tile="standings"]',
    text: 'Standings has the points. Record keeps your wins and trophies. Win the title, or race well enough, and bigger teams call.',
    next: 'ok',
  },
  {
    screen: 'home',
    target: '.home-hero .go',
    text: 'When you are ready, tap Race. Good luck.',
    next: 'tap',
  },
];

/** "Tip 3 of 10" */
export function tourProgress(step: number): string {
  return `Tip ${step + 1} of ${CAREER_TOUR.length}`;
}
