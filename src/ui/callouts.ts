import type { RaceEvent, RaceState } from '../sim';

/** Plain-language text for a sim event, or null when it needs no callout. */
export function calloutFor(
  e: RaceEvent,
  race: RaceState,
): { text: string; seconds: number } | null {
  switch (e.type) {
    case 'countdown':
      return { text: String(e.n), seconds: 0.9 };
    case 'choose':
      return e.locked
        ? { text: 'Too late. Lined up', seconds: 0.9 }
        : { text: e.lane === 0 ? 'Inside line' : 'Outside line', seconds: 0.9 };
    case 'green':
      if (e.restart) return race.push ? null : { text: 'Green! Go!', seconds: 1 };
      return race.push ? null : { text: 'Green!', seconds: 1 };
    case 'caution': {
      const car = race.cars[e.carId];
      return {
        text: car && !car.isPlayer ? `Caution. #${car.num} is around` : 'Caution',
        seconds: 1.6,
      };
    }
    case 'one-to-go':
      return { text: 'One to go. Pick inside or outside', seconds: 1.8 };
    case 'launch':
      return e.result === 'perfect'
        ? { text: 'Perfect restart!', seconds: 1.2 }
        : e.result === 'good'
          ? { text: 'Good jump!', seconds: 1 }
          : { text: 'Too early. No jump.', seconds: 1.2 };
    case 'blocked':
      return e.reason === 'car'
        ? { text: e.dir < 0 ? 'Car low! Hold it' : 'Car high! Hold it', seconds: 1 }
        : null;
    case 'contact':
      return e.kind === 'side'
        ? { text: 'Contact! You got squeezed', seconds: 1.2 }
        : e.kind === 'dump'
          ? { text: 'Too hard! That was a dump, not a bump', seconds: 1.4 }
          : { text: 'You got hit from behind', seconds: 1.2 };
    case 'spin':
      // A spin brings out the yellow on Pro and up; the caution call covers it.
      if (race.caution) return null;
      return spinText(e.carId, race);
    case 'damage':
      return e.level >= 100
        ? null
        : {
            text: e.level >= 75 ? 'Heavy damage' : e.level >= 50 ? 'Car is damaged' : 'Some damage',
            seconds: 1.1,
          };
    case 'loose':
      return { text: 'Too hot! Brake before the turn', seconds: 1.1 };
    case 'slid-up':
      return { text: 'Slid up a lane', seconds: 0.9 };
    case 'wall':
      return { text: 'Into the wall! Brake earlier up top', seconds: 1.1 };
    case 'grudge': {
      const car = race.cars[e.carId];
      return car ? { text: `#${car.num} won't forget that`, seconds: 1.1 } : null;
    }
    case 'block': {
      const car = race.cars[e.carId];
      return car ? { text: `#${car.num} blocks you`, seconds: 0.9 } : null;
    }
    case 'moved-over': {
      const car = race.cars[e.carId];
      return car ? { text: `#${car.num} moves over`, seconds: 0.9 } : null;
    }
    case 'lap':
      return {
        text: e.lapsToGo === 1 ? 'White flag!' : `${e.lapsToGo} to go`,
        seconds: 1.3,
      };
    case 'finished':
      return null;
  }
}

function spinText(carId: number, race: RaceState): { text: string; seconds: number } | null {
  const car = race.cars[carId];
  return car && !car.isPlayer ? { text: `#${car.num} spins!`, seconds: 1 } : null;
}

export function finishLine(position: number): string {
  if (position === 1) return 'Checkered flag. You won it.';
  if (position <= 3) return 'Podium finish.';
  if (position <= 5) return 'Top five.';
  if (position <= 7) return 'Decent run.';
  return 'Rough one.';
}
