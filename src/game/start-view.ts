/**
 * The start screen (`#start`): the first thing the game shows. Two big cards,
 * Career and Quick race, under the title, with Settings top right. The words
 * come from `src/ui/start.ts`; taps go back to `game.ts`.
 */
import type { Career } from '../career/career';
import { careerCard, QUICK_CARD, type StartCard } from '../ui/start';
import { wrenchIcon } from './screen-frame';

export interface StartActions {
  career(): void;
  quick(): void;
  settings(): void;
}

function el(tag: string, cls: string, ...kids: (Node | string | null)[]): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

export function createStartView(card: HTMLElement, actions: StartActions) {
  function pick(c: StartCard, kind: string, onClick: () => void): HTMLElement {
    const b = el(
      'button',
      `start-pick ${kind}`,
      el('span', 'eyebrow px', c.label),
      el('b', 'px', c.title),
      ...c.lines.map((l) => el('span', 'line', l)),
      el('span', 'go-bar px', c.action, el('i', 'arrow')),
    );
    b.addEventListener('click', onClick);
    return b;
  }

  function render(career: Career | null) {
    const set = el('button', 'btn icon');
    set.append(wrenchIcon());
    set.setAttribute('aria-label', 'Settings');
    set.addEventListener('click', actions.settings);
    card.replaceChildren(
      el(
        'header',
        'screen-top',
        el('span', 'chip-spacer'),
        el('h1', 'home-title px', el('i', 'flag'), el('span', '', 'The Chase'), el('i', 'flag')),
        set,
      ),
      el(
        'div',
        'start-picks',
        pick(careerCard(career), 'career', actions.career),
        pick(QUICK_CARD, 'quick', actions.quick),
      ),
    );
  }

  return {
    render,
    focus() {
      card.querySelector<HTMLElement>('.start-pick')?.focus({ preventScroll: true });
    },
  };
}
