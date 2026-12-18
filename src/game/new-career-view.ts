/**
 * Starting a career, Retro Bowl style: a welcome card, the New career screen
 * (name and face, or a random driver), the teams that want you (Nolan,
 * 2026-12-18: offered a ride like at a season's end; the team you sign with
 * makes you a driver for its make), then a news story about the signing.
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
import { rookieBoard, type TeamRow } from '../career/contracts';
import { MAKES, type MakeId } from '../data/makes';
import { HOUSE_SPONSOR } from '../data/roster';
import { REGIONAL_TOUR } from '../data/tour';
import { campLine, dealLine, lineupRows, shopLevel, shortName } from '../ui/teams';
import { makeBadge } from '../ui/make-badge';
import { color } from '../ui/tokens';
import { faceArt, paintFace } from './face-view';
import { starRow } from './hub-view';
import { nameInk } from './logo-view';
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

/** The big team a tour team develops drivers for, or null. */
function campOf(teamId: string): string | null {
  return rookieBoard(1).find((r) => r.teamId === teamId)?.parentName ?? null;
}

/** Each make the tour runs, in board order, with the big teams whose development teams race here. */
function tourMakes(): { make: MakeId; camps: string[] }[] {
  const out: { make: MakeId; camps: string[] }[] = [];
  for (const r of rookieBoard(1)) {
    let m = out.find((x) => x.make === r.make);
    if (!m) out.push((m = { make: r.make, camps: [] }));
    if (r.parentName && !m.camps.includes(r.parentName)) m.camps.push(r.parentName);
  }
  return out;
}

/** The portrait's size on the New career screen, in CSS pixels. */
const FACE_SIZE = 132;

export function createNewCareerView(card: HTMLElement, actions: NewCareerActions) {
  let who: Identity = { name: { first: '', last: '' }, face: 0, teamId: '' };
  /** Seeds Random driver; moves on every tap. */
  let rolls = 0;
  /** Seeds the team offers: a new career hears from a new mix of teams. */
  let offerSeed = 1;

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
          'You are about to start your first season as a stock car driver in the Regional Tour, on a tight budget: 50 CC of Chase Cash.',
        ),
        h(
          'p',
          '',
          'Most tour teams are development teams for the big outfits. Sign with one and you drive for its make. Stay loyal and win, and the bigger series will come calling.',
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

    // The manufacturer (Nolan, 2026-12-18): picked first, then only its teams make offers.
    const makes = tourMakes();
    if (!who.make || !makes.some((m) => m.make === who.make))
      who = { ...who, make: makes[0]?.make ?? 'crestline' };
    const makeRow = h('div', 'seg three nc-teams nc-make-pick');
    makeRow.setAttribute('role', 'group');
    makeRow.setAttribute('aria-label', 'Manufacturer');
    const makeButtons = makes.map((m) => {
      const b = button(
        '',
        [
          h('b', 'px', makeBadge(m.make, 18), h('span', '', MAKES[m.make].name)),
          h('span', '', m.camps.length ? m.camps.map(shortName).join(', ') : 'Independents'),
        ],
        () => {
          who = { ...who, make: m.make };
          markMake();
        },
      );
      makeRow.append(b);
      return [m.make, b] as const;
    });
    const markMake = () => {
      for (const [id, b] of makeButtons) b.setAttribute('aria-pressed', String(id === who.make));
    };
    markMake();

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
      markMake();
    });
    // Continue stays tappable: with a name missing it points at the empty box
    // (a greyed-out button gave no hint, the playtest critic said).
    const go = button('go px hub-go', ['Continue'], () => {
      if (nameReady(who.name)) return offers();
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
          h('h3', 'eyebrow', 'Manufacturer'),
          makeRow,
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

  /** The teams that want a rookie: a list on the left, the picked one on the right. */
  function offers() {
    const rows = rookieBoard(offerSeed, who.make).filter((r) => r.state === 'wants');
    let pick = rows.find((r) => r.teamId === who.teamId) ?? rows[0];
    if (!pick) return news();
    const choose = (r: TeamRow) => {
      pick = r;
      who = { ...who, teamId: r.teamId, seasons: r.seasons };
    };
    choose(pick);

    const list = h('div', 'team-board');
    const detail = h('section', 'hub-panel team-detail');
    const draw = () => {
      list.replaceChildren(
        ...rows.map((r) => {
          const b = button(
            `team-row${r === pick ? ' on' : ''}`,
            [
              h('b', '', makeBadge(r.make, 14), h('span', '', r.teamName)),
              h('span', 'team-row-sub', starRow(r.stars), h('small', 'wants', 'Wants you')),
            ],
            () => {
              choose(r);
              draw();
            },
          );
          b.setAttribute('aria-pressed', String(r === pick));
          return b;
        }),
      );
      if (!pick) return;
      detail.replaceChildren(
        h('div', 'team-head', makeBadge(pick.make, 26), h('p', 'px team-name', pick.teamName)),
        h(
          'div',
          'team-meta',
          starRow(pick.stars),
          h('span', 'make-name px', MAKES[pick.make].name),
          h('span', 'tier-name', campLine(pick) ?? 'Runs on its own'),
        ),
        h('div', 'team-split', h('div', '', facts(pick)), h('div', '', lineup(pick))),
        h('p', 'hub-line', dealLine(pick)),
      );
    };
    draw();
    frame(
      `${MAKES[who.make ?? 'crestline'].name} teams that want you`,
      h(
        'div',
        'hub-cols team-cols',
        h(
          'section',
          'hub-panel nc-offers',
          list,
          h('p', 'hub-line nc-note', 'The bigger tour teams want a proven driver.'),
        ),
        detail,
      ),
      setup,
      'your driver',
      button('go px hub-go', ['Sign'], news),
    );
    focusFirst();
  }

  function facts(r: TeamRow): HTMLElement {
    const fact = (label: string, value: string, unit = '') =>
      h('div', '', h('dt', '', label), h('dd', 'px', value, unit ? h('small', '', unit) : null));
    return h(
      'dl',
      'facts team-facts',
      fact('Shop', String(shopLevel(r)), '/10'),
      fact('Cars', String(r.lineup.length + 1)),
      fact('Deal', String(r.seasons), r.seasons === 1 ? ' season' : ' seasons'),
    );
  }

  function lineup(r: TeamRow): HTMLElement {
    const list = h('ul', 'team-lineup');
    for (const d of lineupRows(REGIONAL_TOUR, r.lineup)) {
      const drv = REGIONAL_TOUR.drivers.find((x) => x.number === d.num);
      const plate = h('span', 'plate px', d.num);
      if (drv) {
        plate.style.background = drv.sponsor.primary;
        plate.style.color = nameInk(drv.sponsor, color.ink, color.inkOnAccent);
      }
      list.append(h('li', '', plate, h('b', '', d.name), h('span', 'stars-num px', `${d.stars}★`)));
    }
    list.append(
      h(
        'li',
        'you',
        h('span', 'plate px', starterTeam(r.teamId).seat),
        h('b', '', 'You'),
        h('span', 'stars-num px', 'Open seat'),
      ),
    );
    return list;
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
      make: MAKES[team.make].name,
      camp: campOf(team.id),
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
      offers,
      'the team offers',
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
      who = { name: { first: '', last: '' }, face: 0, teamId: '' };
      offerSeed = Date.now() >>> 0 || 1;
      welcome();
    },
  };
}
