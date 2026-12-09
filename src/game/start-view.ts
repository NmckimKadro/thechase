/**
 * The start screen (`#start`): the first thing the game shows. Career and
 * Quick race stacked on the left, and on the right your crew's all-time Skill
 * board, or your own Skill until you join a crew (Nolan, 2026-12-09). Settings
 * top right. The words come from `src/ui/start.ts` and `src/ui/crew.ts`; taps
 * go back to `game.ts`.
 */
import type { Career } from '../career/career';
import { careerCard, QUICK_CARD, type StartCard } from '../ui/start';
import type { CrewRow } from '../ui/crew';
import { color } from '../ui/tokens';
import { faceArt } from './face-view';
import { wrenchIcon } from './screen-frame';

export interface StartActions {
  career(): void;
  quick(): void;
  settings(): void;
  /** Join or start a crew, or change your name on the boards. */
  crew(): void;
  /** The full crew boards: Skill and laps. */
  boards(): void;
  /** This week's crew race. */
  week(): void;
}

/** What the right side shows. */
export type StartSide =
  | {
      kind: 'crew';
      name: string;
      code: string;
      rows: CrewRow[];
      /** "Updated 5 min ago" or the offline note. */
      note: string;
      /** The weekly race strip: "Sand Coast, Truck" and "You P4, 1st" or "3 days left". */
      week: { race: string; status: string };
    }
  | {
      kind: 'skill';
      overall: number | null;
      rows: { label: string; value: string }[];
    };

function el(tag: string, cls: string, ...kids: (Node | string | null)[]): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

/** Board faces wear a plain red suit. */
const SUIT = { primary: color.red, secondary: color.ink };

export function createStartView(card: HTMLElement, actions: StartActions) {
  /** A choice card, stacked: its label, title and one line (the last for Career, the first for Quick race). */
  function pick(c: StartCard, kind: string, onClick: () => void): HTMLElement {
    const line = kind === 'career' ? (c.short ?? c.lines[c.lines.length - 1]) : c.lines[0];
    const b = el(
      'button',
      `start-pick ${kind}`,
      el('span', 'eyebrow px', c.label),
      el('b', 'px', c.title),
      line ? el('span', 'line', line) : null,
      el('span', 'go-bar px', c.action, el('i', 'arrow')),
    );
    b.addEventListener('click', onClick);
    return b;
  }

  function button(cls: string, text: string, onClick: () => void, arrow = false): HTMLElement {
    const b = el('button', cls, text, arrow ? el('i', 'arrow') : null);
    b.addEventListener('click', onClick);
    return b;
  }

  function crewSide(s: Extract<StartSide, { kind: 'crew' }>): HTMLElement {
    const list = el('ol', 'crew-list');
    for (const r of s.rows) {
      const li = el(
        'li',
        r.me ? 'me' : '',
        el('span', 'crew-rank px', String(r.rank)),
        faceArt(r.face, SUIT, 28, 'face-art crew-face'),
        el('span', 'crew-name', r.name),
        r.chip ? el('span', 'crew-chip', r.chip) : el('span', ''),
        el('span', 'crew-overall px', r.overall > 0 ? String(r.overall) : '–'),
      );
      if (r.gapBefore) li.classList.add('gap');
      list.append(li);
    }
    return el(
      'section',
      'start-board',
      el(
        'header',
        'start-board-head',
        el('h3', 'eyebrow', s.name),
        el('span', 'eyebrow dim', 'Skill overall'),
      ),
      list,
      el(
        'button',
        'week-strip',
        el('span', 'eyebrow', 'Weekly race'),
        el('b', '', s.week.race),
        el('span', 'week-status', s.week.status),
        el('i', 'arrow'),
      ),
      el(
        'footer',
        'start-board-foot',
        button('crew-code', '', actions.crew),
        button('ghost px crew-more', 'Leaderboards', actions.boards, true),
      ),
    );
  }

  function skillSide(s: Extract<StartSide, { kind: 'skill' }>): HTMLElement {
    const grid = el('dl', 'skill-grid');
    for (const r of s.rows)
      grid.append(el('div', '', el('dt', '', r.label), el('dd', 'px', r.value)));
    return el(
      'section',
      'start-board',
      el(
        'header',
        'start-board-head',
        el('h3', 'eyebrow', 'Your skill'),
        el('span', 'skill-overall px', s.overall === null ? '–' : String(s.overall)),
      ),
      el(
        'p',
        'skill-about',
        s.overall === null
          ? 'Race on Pro or Legend to earn it. It measures your driving, not your car.'
          : 'Your driving, not your car. Every race counts.',
      ),
      grid,
      el(
        'footer',
        'start-board-foot',
        el('span', 'skill-crew-note', 'Race your friends'),
        button('ghost px crew-more', 'Join a crew', actions.crew, true),
      ),
    );
  }

  function render(career: Career | null, side: StartSide) {
    const set = el('button', 'btn icon');
    set.append(wrenchIcon());
    set.setAttribute('aria-label', 'Settings');
    set.addEventListener('click', actions.settings);
    const board = side.kind === 'crew' ? crewSide(side) : skillSide(side);
    board.querySelector('.week-strip')?.addEventListener('click', actions.week);
    if (side.kind === 'crew') {
      const code = board.querySelector<HTMLElement>('.crew-code');
      code?.append(el('span', 'eyebrow dim', 'Crew code'), el('b', 'px', side.code));
      if (side.note.startsWith('Offline')) code?.append(el('small', '', 'Offline'));
      code?.setAttribute('aria-label', `Crew code ${side.code}. Crew settings`);
    }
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
        el(
          'div',
          'start-stack',
          pick(careerCard(career), 'career', actions.career),
          pick(QUICK_CARD, 'quick', actions.quick),
        ),
        board,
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
