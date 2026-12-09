/**
 * The Settings screen: full screen like the career screens, with a Home button
 * top left. The career's race options (difficulty, race length, the tour,
 * restart) sit on the left, the device toggles on the right. Restarting a
 * career asks first, on a card over the screen. Words and rows come from
 * `src/ui/settings.ts`; every change goes back to the game through
 * `SettingsActions`.
 */
import type { Career } from '../career/career';
import { money } from '../data/purse';
import { backButton, screenFoot, screenTop } from './screen-frame';
import type { RaceLength } from '../data/race-length';
import type { Difficulty } from '../sim';
import {
  careerLine,
  DIFFICULTY_CHOICES,
  difficultyAbout,
  LENGTH_CHOICES,
  lengthLine,
  restartWarning,
  TOGGLE_GROUPS,
  type ToggleKey,
} from '../ui/settings';
import { CONTROL_CHOICES, controlAbout, controlLines, type ControlScheme } from '../ui/controls';

export interface SettingsActions {
  back(): void;
  difficulty(d: Difficulty): void;
  length(l: RaceLength): void;
  toggle(key: ToggleKey): void;
  controls(c: ControlScheme): void;
  /** Delete the career (after the player confirmed). */
  restart(): void;
  newCareer(): void;
  tour(): void;
  tutorial(): void;
  /** Leave for the start screen (Career or Quick race). */
  mainMenu(): void;
}

export interface SettingsState {
  career: Career | null;
  /** The career's options, or the ones a new career would start on. */
  difficulty: Difficulty;
  length: RaceLength;
  /** Opened from the start screen: back goes there, and there's no Main menu button. */
  fromStart: boolean;
  toggles: Record<ToggleKey, boolean>;
  controls: ControlScheme;
}

type Kids = (Node | string | null | false)[];

function h(tag: string, cls: string, ...kids: Kids): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

function button(cls: string, kids: Kids, onClick: () => void): HTMLButtonElement {
  const b = h('button', cls, ...kids) as HTMLButtonElement;
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function picker<T extends string>(
  label: string,
  options: readonly { id: T; label: string }[],
  current: T,
  pick: (v: T) => void,
): HTMLElement {
  const seg = h('div', 'seg three compact');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', label);
  for (const o of options) {
    const b = button('', [h('b', 'px', o.label)], () => pick(o.id));
    b.setAttribute('aria-pressed', String(o.id === current));
    seg.append(b);
  }
  return seg;
}

export function createSettingsView(card: HTMLElement, actions: SettingsActions) {
  /** True while the restart card is up. */
  let confirming = false;
  let last: SettingsState | null = null;
  /** The page shown: the career's options, or the device toggles. */
  let page: 'career' | 'controls' | 'device' = 'career';

  function careerPanel(s: SettingsState): HTMLElement {
    const panel = h(
      'section',
      'hub-panel set-career',
      h('h3', 'eyebrow', 'Career'),
      h('p', 'hub-line', careerLine(s.career)),
      h('p', 'set-label px', 'Difficulty'),
      picker('Difficulty', DIFFICULTY_CHOICES, s.difficulty, actions.difficulty),
      h('p', 'hub-line set-about', difficultyAbout(s.difficulty)),
      h('p', 'set-label px', 'Race length'),
      picker('Race length', LENGTH_CHOICES, s.length, actions.length),
      h('p', 'hub-line set-about', lengthLine(s.career, s.length)),
    );
    return panel;
  }

  function togglePanels(s: SettingsState): HTMLElement[] {
    return TOGGLE_GROUPS.map((g) => {
      const list = h('div', 'set-toggles');
      for (const r of g.rows) {
        const on = s.toggles[r.key];
        const b = button(
          'set-toggle',
          [
            h('span', 'what', h('b', '', r.label), h('small', '', r.about)),
            h('span', 'switch px', h('i', ''), on ? 'On' : 'Off'),
          ],
          () => actions.toggle(r.key),
        );
        b.setAttribute('role', 'switch');
        b.setAttribute('aria-checked', String(on));
        list.append(b);
      }
      return h('section', 'hub-panel', h('h3', 'eyebrow', g.title), list);
    });
  }

  /** The race controls: the scheme on the left, how it drives on the right. */
  function controlPanels(s: SettingsState): HTMLElement[] {
    const how = h('div', 'set-how');
    for (const l of controlLines(s.controls)) {
      how.append(h('p', 'set-more', h('span', 'what', h('b', '', l.what), h('small', '', l.how))));
    }
    return [
      h(
        'section',
        'hub-panel',
        h('h3', 'eyebrow', 'Race controls'),
        h('p', 'hub-line', 'Try each one. You can switch any time.'),
        picker('Race controls', CONTROL_CHOICES, s.controls, actions.controls),
        h('p', 'hub-line set-about', controlAbout(s.controls)),
      ),
      h('section', 'hub-panel', h('h3', 'eyebrow', 'How it drives'), how),
    ];
  }

  /** One thing to do: what it is on the left, its button on the right. */
  function moreRow(title: string, about: string, btn: HTMLElement): HTMLElement {
    return h('div', 'set-more', h('span', 'what', h('b', '', title), h('small', '', about)), btn);
  }

  /** The career's other actions (tour, restart or start) and the driving lesson. */
  function morePanel(s: SettingsState): HTMLElement {
    return h(
      'section',
      'hub-panel',
      h('h3', 'eyebrow', 'Help and career'),
      s.career
        ? moreRow(
            'Career tour',
            'The tips on the main screens again.',
            button('ghost px', ['Show me'], actions.tour),
          )
        : moreRow(
            'New career',
            'Name your driver, pick a team.',
            button('go px', ['Start'], actions.newCareer),
          ),
      moreRow(
        'Learn to drive',
        'A short race on the controls.',
        button('ghost px', ['Race'], actions.tutorial),
      ),
      s.career
        ? moreRow(
            'Restart career',
            'Deletes it, after asking.',
            button('ghost px danger', ['Restart'], () => {
              confirming = true;
              redraw();
            }),
          )
        : null,
    );
  }

  function confirmCard(career: Career): HTMLElement {
    const w = restartWarning(career);
    const keep = button('ghost px', ['Keep my career'], () => {
      confirming = false;
      redraw();
    });
    const sheet = h(
      'div',
      'set-confirm',
      h(
        'div',
        'set-confirm-card',
        h('h3', 'px', w.title),
        h('p', '', w.body),
        h(
          'div',
          'row',
          keep,
          button('go px', ['Delete career'], () => {
            confirming = false;
            actions.restart();
          }),
        ),
      ),
    );
    sheet.setAttribute('role', 'alertdialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', w.title);
    requestAnimationFrame(() => keep.focus({ preventScroll: true }));
    return sheet;
  }

  /** The two pages, picked in the bottom row: the career, then sound and display. */
  function pagePick(): HTMLElement {
    const seg = h('div', 'seg foot-pages');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Settings page');
    for (const [id, label] of [
      ['career', 'Career'],
      ['controls', 'Controls'],
      ['device', 'Sound and display'],
    ] as const) {
      const b = button('px', [label], () => {
        page = id;
        redraw();
      });
      b.setAttribute('aria-pressed', String(page === id));
      seg.append(b);
    }
    return seg;
  }

  function redraw() {
    if (last) render(last);
  }

  function render(s: SettingsState) {
    last = s;
    if (!s.career) confirming = false;
    const keep = card.querySelector('.hub-body')?.scrollTop ?? 0;
    const homeBtn = backButton(s.fromStart ? 'the main menu' : 'home', () => {
      confirming = false;
      actions.back();
    });
    const body = h(
      'div',
      'hub-body',
      h(
        'div',
        'hub-cols',
        ...(page === 'career'
          ? [careerPanel(s), morePanel(s)]
          : page === 'controls'
            ? controlPanels(s)
            : togglePanels(s)),
      ),
    );
    card.replaceChildren(
      screenTop(
        'Settings',
        s.career ? money(s.career.money) : null,
        s.career ? `Year ${s.career.year}` : null,
      ),
      body,
      screenFoot(
        homeBtn,
        pagePick(),
        h('span', 'foot-gap'),
        s.fromStart
          ? null
          : button('ghost px hub-go', ['Main menu'], () => {
              confirming = false;
              actions.mainMenu();
            }),
      ),
    );
    if (confirming && s.career) card.append(confirmCard(s.career));
    body.scrollTop = keep;
  }

  return {
    render,
    /** Called when the screen opens: no restart card left over. */
    open(s: SettingsState) {
      confirming = false;
      page = 'career';
      render(s);
      card.querySelector<HTMLElement>('.hub-home')?.focus({ preventScroll: true });
    },
    /** Escape closes the restart card first. */
    get confirming() {
      return confirming;
    },
  };
}
