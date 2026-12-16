/**
 * Starting a career, Retro Bowl style: a welcome card, the New career screen
 * (name, face, team, or a random driver), then a news story about the signing.
 * Full screen like home. Hands the picks back to `game.ts` through `done`;
 * Back on the first two steps goes home without starting anything.
 */
import {
  FACE_COUNT,
  cleanName,
  nameReady,
  NAME_MAX,
  randomIdentity,
  signingNews,
  starterTeam,
  stepFace,
  type Identity,
} from '../career/identity';
import { DRIVER } from '../career/driver';
import { HOUSE_SPONSOR } from '../data/roster';
import { REGIONAL_TOUR, STARTER_TEAMS } from '../data/tour';
import { faceArt, paintFace } from './face-view';
import { backButton, screenFoot, screenTop } from './screen-frame';

export interface NewCareerActions {
  /** Back to home, nothing started. */
  back(): void;
  /** The player signed: start the career with these picks. */
  done(who: Identity): void;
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

/** The portrait's size on the New career screen, in CSS pixels. */
const FACE_SIZE = 132;

export function createNewCareerView(card: HTMLElement, actions: NewCareerActions) {
  let who: Identity = {
    name: { first: '', last: '' },
    face: 0,
    teamId: STARTER_TEAMS[0]?.id ?? '',
  };
  /** Seeds Random driver; moves on every tap. */
  let rolls = 0;

  const suit = HOUSE_SPONSOR;

  /** The shared frame: title on top, the back arrow and this step's buttons along the bottom. */
  function frame(
    title: string,
    body: HTMLElement,
    back: () => void,
    where: string,
    ...foot: HTMLElement[]
  ) {
    card.replaceChildren(
      screenTop(title, null, null),
      body,
      screenFoot(backButton(where, back), h('span', 'foot-gap'), ...foot),
    );
  }

  function welcome() {
    frame(
      'New career',
      h(
        'section',
        'nc-welcome',
        h('h1', 'px', 'Welcome to The Chase'),
        h(
          'p',
          '',
          'You are about to start your first season as a stock car driver, in the Regional Tour with a small team and a tight budget: 50 CC of Chase Cash.',
        ),
        h(
          'p',
          '',
          'Win races, build up the shop and sign better sponsors, and the bigger series will come calling.',
        ),
        button('go px', ['Continue'], setup),
      ),
      actions.back,
      'home',
    );
    focusFirst();
  }

  function setup() {
    const field = (label: string, key: 'first' | 'last') => {
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = NAME_MAX;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('autocapitalize', 'words');
      input.setAttribute('enterkeyhint', key === 'first' ? 'next' : 'done');
      input.value = who.name[key];
      input.placeholder = 'Type a name';
      input.addEventListener('input', () => {
        const clean = cleanName(input.value);
        if (clean !== input.value) input.value = clean;
        who = { ...who, name: { ...who.name, [key]: clean } };
        input.classList.remove('need');
        markGo();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (key === 'first') last.focus();
        else input.blur();
      });
      const wrap = h('label', 'nc-field', h('span', 'eyebrow', label), input);
      return { wrap, input };
    };
    const first = field('First name', 'first');
    const last = field('Last name', 'last').input;
    const lastWrap = last.parentElement as HTMLElement;

    const portrait = faceArt(who.face, suit, FACE_SIZE, 'face-art nc-face');
    const faceNo = h('small', 'nc-face-no', '');
    const showFace = () => {
      paintFace(portrait, who.face, suit, FACE_SIZE);
      faceNo.textContent = `Face ${who.face + 1} of ${FACE_COUNT}`;
    };
    showFace();
    const step = (dir: 1 | -1) => {
      who = { ...who, face: stepFace(who.face, dir) };
      showFace();
    };
    const prev = button('step px', [h('i', 'chev')], () => step(-1));
    prev.setAttribute('aria-label', 'Previous face');
    const next = button('step px nc-next', [h('i', 'chev')], () => step(1));
    next.setAttribute('aria-label', 'Next face');

    const teams = h('div', 'seg three nc-teams');
    teams.setAttribute('role', 'group');
    teams.setAttribute('aria-label', 'Team');
    const teamButtons = STARTER_TEAMS.map((t) => {
      const b = button('', [h('b', 'px', t.name), h('span', '', t.pitch)], () => {
        who = { ...who, teamId: t.id };
        markTeam();
      });
      teams.append(b);
      return [t.id, b] as const;
    });
    const markTeam = () => {
      for (const [id, b] of teamButtons) b.setAttribute('aria-pressed', String(id === who.teamId));
    };
    markTeam();

    const random = button('ghost px hub-go', ['Random driver'], () => {
      rolls++;
      const seed = (Date.now() ^ Math.imul(rolls, 0x9e3779b9)) >>> 0;
      who = randomIdentity(seed);
      first.input.value = who.name.first;
      last.value = who.name.last;
      first.input.classList.remove('need');
      last.classList.remove('need');
      markGo();
      showFace();
      markTeam();
    });
    // Continue stays tappable: with a name missing it points at the empty box
    // (a greyed-out button gave no hint, the playtest critic said).
    const go = button('go px hub-go', ['Continue'], () => {
      if (nameReady(who.name)) return news();
      const empty = [first.input, last].filter((i) => cleanName(i.value).trim() === '');
      for (const i of empty.length ? empty : [first.input, last]) i.classList.add('need');
      (empty[0] ?? first.input).focus();
    });
    const markGo = () => go.classList.toggle('waiting', !nameReady(who.name));
    markGo();

    frame(
      'New career',
      h(
        'div',
        'nc-body',
        h(
          'section',
          'hub-panel nc-who',
          h('h3', 'eyebrow', 'Your name'),
          h('div', 'nc-names', first.wrap, lastWrap),
          h('h3', 'eyebrow', 'Team'),
          teams,
        ),
        h(
          'section',
          'hub-panel nc-face-panel',
          h('h3', 'eyebrow', 'Face'),
          portrait,
          h('div', 'nc-face-row', prev, faceNo, next),
        ),
      ),
      welcome,
      'the welcome',
      random,
      go,
    );
    first.input.focus({ preventScroll: true });
  }

  function news() {
    const team = starterTeam(who.teamId);
    const story = signingNews({
      name: who.name,
      age: DRIVER.startAge,
      teamName: team.name,
      seriesName: REGIONAL_TOUR.name,
      number: team.seat,
      sponsor: '',
      opener: REGIONAL_TOUR.schedule[0]?.name ?? 'season opener',
    });
    frame(
      'News',
      h(
        'section',
        'nc-news',
        faceArt(who.face, suit, 96, 'face-art nc-news-face'),
        h(
          'div',
          '',
          h('h1', 'px', `${team.name} signs ${who.name.last.trim()}`),
          ...story.map((p) => h('p', '', p)),
        ),
      ),
      setup,
      'your driver',
      button('go px hub-go', ['Find a sponsor'], () => actions.done(who)),
    );
    focusFirst();
  }

  function focusFirst() {
    card.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }

  return {
    /** Opens on the welcome card with a blank driver. */
    open() {
      who = { name: { first: '', last: '' }, face: 0, teamId: STARTER_TEAMS[0]?.id ?? '' };
      welcome();
    },
  };
}
