/**
 * The post-race interview, like Retro Bowl's press conference: a pit reporter
 * asks one question about the race's big moment and the driver picks one of
 * three answers. Then the reply and what it did (fans, rep, a rival), and
 * Continue. Full screen in the shared frame; the back arrow is "no comment".
 */
import { answerLean, type Interview, type InterviewAnswer } from '../career/interview';
import { FACE } from '../render/palette';
import { faceArt } from './face-view';
import { backButton, screenFoot, screenTop } from './screen-frame';

export interface InterviewActions {
  /** The player picked answer `index` (null: no comment). Returns the effects in words. */
  answer(index: number | null): string;
  /** Done: on to home. */
  done(): void;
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

export function createInterviewView(card: HTMLElement, actions: InterviewActions) {
  let money = '';
  let year = '';
  let answered = false;

  function frame(iv: Interview, right: HTMLElement, ...foot: HTMLElement[]) {
    const r = iv.reporter;
    card.replaceChildren(
      screenTop(iv.pre ? 'Race day' : 'Interview', money, year),
      h(
        'div',
        'iv-body',
        h(
          'section',
          'iv-ask',
          h(
            'div',
            'iv-who',
            faceArt(r.face, FACE.crew, 64, 'face-art iv-face', { chief: true }),
            h('div', '', h('b', 'px', r.name), h('small', '', r.outlet)),
          ),
          h('p', 'iv-question', iv.question),
        ),
        right,
      ),
      screenFoot(
        backButton('home', () => {
          if (!answered) actions.answer(null);
          actions.done();
        }),
        h('span', 'foot-gap'),
        ...foot,
      ),
    );
  }

  function ask(iv: Interview) {
    frame(
      iv,
      h(
        'ol',
        'iv-answers',
        ...iv.answers.map((a, i) =>
          h(
            'li',
            '',
            button(
              'ghost iv-answer',
              [h('span', '', a.text), h('small', 'px', answerLean(a))],
              () => picked(iv, a, actions.answer(i)),
            ),
          ),
        ),
      ),
    );
    card.querySelector<HTMLElement>('.iv-answer')?.focus({ preventScroll: true });
  }

  function picked(iv: Interview, a: InterviewAnswer, effects: string) {
    answered = true;
    const go = button('go px hub-go', [iv.pre ? 'Race' : 'Continue'], () => actions.done());
    frame(
      iv,
      h(
        'section',
        'iv-said',
        h('p', 'iv-quote', `“${a.text}”`),
        h('p', 'iv-reply', a.reply),
        h('p', 'iv-effects px', effects),
      ),
      go,
    );
    go.focus({ preventScroll: true });
  }

  return {
    open(iv: Interview, chip: { money: string; year: string }) {
      money = chip.money;
      year = chip.year;
      answered = false;
      ask(iv);
    },
  };
}
