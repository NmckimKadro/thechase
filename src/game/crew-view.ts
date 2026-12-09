/**
 * Two screens on one card (`#crew`), framed like the career screens:
 *  - Crew: your name on the boards, the crews you're in (Leave), and join one
 *    by its code or start one (you get a code to send friends).
 *  - Leaderboards: a crew's all-time Skill board on the left (paged) and, on
 *    the right, every member's best lap at one track and series, picked with
 *    arrows. Laps come from Pro and Legend races only.
 *  - Weekly race: this week's race for everyone (track, series, your car and
 *    starting spot, days left, your best) on the left, and the crew's best
 *    finishes this week on the right, with Race in the bottom row.
 * The words come from `src/ui/crew.ts` and `src/ui/weekly.ts`; every action
 * goes back to game.ts.
 */
import { backButton, screenFoot, screenTop } from './screen-frame';
import { faceArt } from './face-view';
import { color } from '../ui/tokens';
import { crewPage, lapBoards, lapRows, lapTitle, type CrewRow } from '../ui/crew';
import type { Board } from '../online/client';
import { lastWinnerLine, weeklyRows } from '../ui/weekly';

export type CrewMode = 'crew' | 'boards' | 'week';

/** This week's race, in words, for the Weekly race screen. */
export interface WeekView {
  track: string;
  series: string;
  /** "Short race, 20 cars, Pro". */
  terms: string;
  /** "You drive the #17 from P12." */
  car: string;
  /** "3 days left". */
  left: string;
  /** "Your best: P4 of 20, 3 tries." */
  mine: string;
}

export interface CrewActions {
  back(): void;
  setName(name: string): void;
  join(code: string): void;
  create(name: string): void;
  leave(code: string): void;
  boards(): void;
  crew(): void;
  week(): void;
  /** Run this week's race. */
  race(): void;
}

export interface CrewState {
  name: string;
  myId: string;
  boards: Board[];
  /** Waiting on the server. */
  busy: boolean;
  /** A line about the last action: "Joined Friday Night." or what went wrong. */
  message: string;
  /** Offline or the server isn't set up: the boards come from the last fetch. */
  note: string;
  week: WeekView;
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
function input(cls: string, label: string, value: string, max: number): HTMLInputElement {
  const i = document.createElement('input');
  i.className = cls;
  i.type = 'text';
  i.value = value;
  i.maxLength = max;
  i.autocomplete = 'off';
  i.spellcheck = false;
  i.setAttribute('aria-label', label);
  i.placeholder = label;
  return i;
}
const SUIT = { primary: color.red, secondary: color.ink };
const ARROW = 'M2 12 11 3.5V9h11v6H11v5.5z';
function arrowIcon(flip: boolean): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (flip) svg.style.transform = 'scaleX(-1)';
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ARROW);
  svg.append(p);
  return svg;
}

export function createCrewView(card: HTMLElement, actions: CrewActions) {
  let mode: CrewMode = 'crew';
  let crewAt = 0;
  let page = 0;
  let lapAt = 0;
  let last: CrewState | null = null;

  function crewScreen(s: CrewState): Node[] {
    const name = input('crew-input', 'Your name', s.name, 30);
    const saveName = button('ghost px', ['Save'], () => actions.setName(name.value));
    const mine = h('ul', 'crew-mine');
    for (const b of s.boards) {
      mine.append(
        h(
          'li',
          '',
          h(
            'span',
            'what',
            h('b', '', b.name),
            h(
              'small',
              'px',
              `Code ${b.code}, ${b.members.length} ${b.members.length === 1 ? 'driver' : 'drivers'}`,
            ),
          ),
          button('ghost px', ['Leave'], () => actions.leave(b.code)),
        ),
      );
    }
    if (s.boards.length === 0)
      mine.append(h('li', 'empty', 'No crew yet. Join a friend’s or start one.'));
    const code = input('crew-input code', 'Crew code', '', 6);
    code.autocapitalize = 'characters';
    const crewName = input('crew-input', 'Crew name', '', 20);
    const join = button('go px', ['Join'], () => actions.join(code.value));
    const start = button('ghost px', ['Start'], () => actions.create(crewName.value));
    for (const b of [saveName, join, start]) b.disabled = s.busy;
    return [
      screenTop('Crew', null, null),
      h(
        'div',
        'hub-cols crew-cols',
        h(
          'section',
          'hub-panel',
          h('h3', 'eyebrow', 'You on the boards'),
          h('div', 'crew-form', name, saveName),
          h('h3', 'eyebrow crew-sub', 'Your crews'),
          mine,
        ),
        h(
          'section',
          'hub-panel',
          h('h3', 'eyebrow', 'Join a crew'),
          h('div', 'crew-form', code, join),
          h('h3', 'eyebrow crew-sub', 'Start a crew'),
          h('div', 'crew-form', crewName, start),
          h(
            'p',
            'hub-line crew-msg',
            s.busy
              ? 'Talking to the server…'
              : s.message || s.note || 'Send your code to friends. No sign-in.',
          ),
        ),
      ),
      screenFoot(
        backButton('the start screen', actions.back),
        h('span', 'foot-gap'),
        s.boards.length > 0 ? button('go px hub-go', ['Leaderboards'], actions.boards) : null,
      ),
    ];
  }

  function skillRow(r: CrewRow): HTMLElement {
    return h(
      'li',
      r.me ? 'me' : '',
      h('span', 'crew-rank px', String(r.rank)),
      faceArt(r.face, SUIT, 24, 'face-art crew-face'),
      h('span', 'crew-name', r.name),
      r.chip ? h('span', 'crew-chip', r.chip) : h('span', ''),
      h('span', 'crew-overall px', r.overall > 0 ? String(r.overall) : '–'),
    );
  }

  function boardsScreen(s: CrewState): Node[] {
    const board = s.boards[Math.min(crewAt, s.boards.length - 1)];
    if (!board) return crewScreen(s);
    const per = 4;
    const pages = Math.max(1, Math.ceil(board.members.length / per));
    page = Math.min(page, pages - 1);
    const skill = h('ol', 'crew-list');
    for (const r of crewPage(board, s.myId, page, per)) skill.append(skillRow(r));
    const tracks = lapBoards(board);
    lapAt = tracks.length ? ((lapAt % tracks.length) + tracks.length) % tracks.length : 0;
    const at = tracks[lapAt];
    const laps = h('ol', 'lap-list');
    let title: HTMLElement = h('p', 'hub-line', 'No laps yet. Race on Pro or Legend to post one.');
    if (at) {
      const t = lapTitle(at.series, at.track);
      title = h(
        'div',
        'lap-pick',
        button('step', [arrowIcon(false)], () => {
          lapAt--;
          redraw();
        }),
        h('span', 'what', h('b', '', t.track), h('small', 'px', t.series)),
        button('step', [arrowIcon(true)], () => {
          lapAt++;
          redraw();
        }),
      );
      for (const r of lapRows(board, at.series, at.track, s.myId).slice(0, 4)) {
        laps.append(
          h(
            'li',
            r.me ? 'me' : '',
            h('span', 'crew-rank px', String(r.rank)),
            h('span', 'crew-name', r.name, h('small', '', r.when)),
            h('span', 'lap-gap px', r.gap),
            h('span', 'crew-overall px', r.time),
          ),
        );
      }
    }
    const pageStep =
      pages > 1
        ? h(
            'div',
            'qr-stepper',
            button('step', [arrowIcon(false)], () => {
              page = (page + pages - 1) % pages;
              redraw();
            }),
            h('span', 'px', `${page + 1} / ${pages}`),
            button('step', [arrowIcon(true)], () => {
              page = (page + 1) % pages;
              redraw();
            }),
          )
        : null;
    const nextCrew =
      s.boards.length > 1
        ? button('ghost px', ['Next crew'], () => {
            crewAt = (crewAt + 1) % s.boards.length;
            page = 0;
            lapAt = 0;
            redraw();
          })
        : null;
    return [
      screenTop(board.name, null, `Code ${board.code}`),
      h(
        'div',
        'hub-cols crew-cols boards-cols',
        h(
          'section',
          'hub-panel',
          h(
            'header',
            'start-board-head',
            h('h3', 'eyebrow', 'All-time skill'),
            h('span', 'eyebrow dim', s.note),
          ),
          skill,
        ),
        h('section', 'hub-panel', h('h3', 'eyebrow', 'Fastest laps'), title, laps),
      ),
      screenFoot(
        backButton('the start screen', actions.back),
        pageStep,
        h('span', 'foot-gap'),
        nextCrew,
        button('ghost px', ['Weekly race'], actions.week),
        button('ghost px', ['Crew'], actions.crew),
      ),
    ];
  }

  function pageStepper(pages: number): HTMLElement | null {
    if (pages <= 1) return null;
    return h(
      'div',
      'qr-stepper',
      button('step', [arrowIcon(false)], () => {
        page = (page + pages - 1) % pages;
        redraw();
      }),
      h('span', 'px', `${page + 1} / ${pages}`),
      button('step', [arrowIcon(true)], () => {
        page = (page + 1) % pages;
        redraw();
      }),
    );
  }

  function nextCrewButton(s: CrewState): HTMLElement | null {
    return s.boards.length > 1
      ? button('ghost px', ['Next crew'], () => {
          crewAt = (crewAt + 1) % s.boards.length;
          page = 0;
          redraw();
        })
      : null;
  }

  function weekScreen(s: CrewState): Node[] {
    const board = s.boards[Math.min(crewAt, s.boards.length - 1)] ?? null;
    const w = s.week;
    const list = h('ol', 'crew-list week-list');
    const all = board ? weeklyRows(board, s.myId, Infinity) : [];
    const per = 4;
    const pages = Math.max(1, Math.ceil(all.length / per));
    page = Math.min(page, pages - 1);
    const rows = all.slice(page * per, page * per + per);
    for (const r of rows) {
      const li = h(
        'li',
        r.me ? 'me' : '',
        h('span', 'crew-rank px', String(r.rank)),
        faceArt(r.face, SUIT, 24, 'face-art crew-face'),
        h('span', 'crew-name', r.name, h('small', '', r.note)),
        h('span', 'crew-overall px', r.finish),
      );
      list.append(li);
    }
    if (rows.length === 0)
      list.append(
        h(
          'li',
          'empty',
          board ? 'Nobody has run it yet. Be first.' : 'Join a crew to race your friends.',
        ),
      );
    const last = board ? lastWinnerLine(board) : '';
    return [
      screenTop('Weekly race', null, w.left),
      h(
        'div',
        'hub-cols crew-cols week-cols',
        h(
          'section',
          'hub-panel week-race',
          h('h3', 'eyebrow', 'Same race for everyone'),
          h('p', 'week-track px', w.track),
          h('p', 'week-series px', w.series),
          h('p', 'hub-line', w.terms),
          h('p', 'hub-line', w.car),
          h('p', 'week-mine', w.mine),
          h(
            'p',
            'hub-line week-rules',
            'Run it as often as you like. Your best finish counts, best lap breaks ties.',
          ),
        ),
        h(
          'section',
          'hub-panel',
          h(
            'header',
            'start-board-head',
            h('h3', 'eyebrow', board ? board.name : 'Your crew'),
            h('span', 'eyebrow dim', s.note || 'Best finish'),
          ),
          list,
          last ? h('p', 'hub-line week-last', last) : null,
        ),
      ),
      screenFoot(
        backButton('the start screen', actions.back),
        pageStepper(pages),
        h('span', 'foot-gap'),
        nextCrewButton(s),
        button('go px hub-go', ['Race'], actions.race),
      ),
    ];
  }

  function redraw() {
    if (!last) return;
    card.replaceChildren(
      ...(mode === 'crew'
        ? crewScreen(last)
        : mode === 'week'
          ? weekScreen(last)
          : boardsScreen(last)),
    );
  }

  return {
    open(m: CrewMode, s: CrewState) {
      if (m !== mode) {
        page = 0;
        lapAt = 0;
      }
      mode = m;
      last = s;
      redraw();
    },
    update(s: CrewState) {
      last = s;
      redraw();
    },
    get mode() {
      return mode;
    },
  };
}
