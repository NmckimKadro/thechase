/**
 * Shows the career tour (`src/ui/career-tour.ts`) over home and the career
 * screens: the rest of the screen dims, a ring marks what the tip is about,
 * and the tip box sits beside it. On an OK step only the tip's buttons work;
 * on a tap step the marked thing works too, and tapping it moves the tour on.
 * Skip tour ends it at any step.
 */
import { CAREER_TOUR, tourProgress, type TourScreen } from '../ui/career-tour';

export interface TourHost {
  /** The screen showing now, or null when it's none of the tour's screens. */
  screen(): TourScreen | null;
  /** The tour ended, finished or skipped. */
  ended(): void;
}

type Kids = (Node | string | null | false)[];

function h(tag: string, cls: string, ...kids: Kids): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

/** Room between the ring and what it marks, and between the ring and the tip. */
const PAD = 6;
const GAP = 12;
/** The narrowest the tip gets to fit beside what it marks. */
const MIN_TIP = 220;

export function createTourView(root: HTMLElement, host: TourHost) {
  const spot = h('div', 'tour-spot');
  const shade = h('div', 'tour-shade');
  const count = h('small', 'tour-step', '');
  const text = h('p', '', '');
  const ok = h('button', 'go px', 'OK') as HTMLButtonElement;
  const skip = h('button', 'link', 'Skip tour') as HTMLButtonElement;
  const actionsRow = h('div', 'tour-actions', skip, ok);
  const tip = h('div', 'tour-tip', count, text, actionsRow);
  tip.setAttribute('role', 'dialog');
  tip.setAttribute('aria-live', 'polite');
  const layer = h('div', 'tour', shade, spot, tip);
  layer.hidden = true;
  root.append(layer);

  let step = -1;
  let frame = 0;
  let shownKey = '';

  const current = () => CAREER_TOUR[step];

  function target(): HTMLElement | null {
    const s = current();
    if (!s?.target) return null;
    // The visible one: home and the hub are both in the page.
    for (const el of document.querySelectorAll<HTMLElement>(s.target)) {
      if (el.offsetParent !== null || el.getClientRects().length > 0) return el;
    }
    return null;
  }

  function stop() {
    step = -1;
    layer.hidden = true;
    cancelAnimationFrame(frame);
    document.removeEventListener('click', guard, true);
    host.ended();
  }

  function advance() {
    step++;
    if (step >= CAREER_TOUR.length) {
      stop();
      return;
    }
    shownKey = '';
    place();
  }

  /** Clicks outside the tip (and the marked thing, on a tap step) do nothing. */
  function guard(e: MouseEvent) {
    if (step < 0 || layer.hidden) return;
    const t = e.target as Node | null;
    if (t && tip.contains(t)) return;
    const s = current();
    const el = target();
    if (s?.next === 'tap' && el && t && el.contains(t)) {
      // Let the tap through, then move on once the screen has changed.
      setTimeout(advance, 0);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function place() {
    cancelAnimationFrame(frame);
    if (step < 0) return;
    const s = current();
    const onScreen = s && host.screen() === s.screen;
    layer.hidden = !onScreen;
    if (s && onScreen) {
      const el = target();
      const r = el?.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // The safe area (the notch and the home bar), from the layer's padding.
      const cs = getComputedStyle(layer);
      const safe = {
        l: parseFloat(cs.paddingLeft) || 0,
        r: parseFloat(cs.paddingRight) || 0,
        t: parseFloat(cs.paddingTop) || 0,
        b: parseFloat(cs.paddingBottom) || 0,
      };
      const key = r
        ? `${step}:${r.left}:${r.top}:${r.width}:${r.height}:${vw}:${vh}`
        : `${step}:${vw}:${vh}`;
      if (key !== shownKey) {
        shownKey = key;
        count.textContent = tourProgress(step);
        text.textContent = s.text;
        ok.hidden = s.next !== 'ok';
        layer.classList.toggle('tap', s.next === 'tap');
        if (r) {
          spot.hidden = false;
          shade.hidden = true;
          Object.assign(spot.style, {
            left: `${r.left - PAD}px`,
            top: `${r.top - PAD}px`,
            width: `${r.width + PAD * 2}px`,
            height: `${r.height + PAD * 2}px`,
          });
          // Beside the mark on the side with more room; above or below if neither side has it.
          tip.style.width = '';
          let tw = tip.offsetWidth;
          const room = {
            left: r.left - GAP - PAD - safe.l,
            right: vw - r.right - GAP - PAD - safe.r,
          };
          // A side a little short of room still takes a narrower tip.
          const side = Math.max(room.left, room.right);
          if (side < tw + 8 && side >= MIN_TIP + 8) {
            tip.style.width = `${Math.floor(side - 8)}px`;
            tw = tip.offsetWidth;
          }
          const th = tip.offsetHeight;
          let x: number;
          let y: number;
          if (side >= tw + 8) {
            x = room.right >= room.left ? r.right + PAD + GAP : r.left - PAD - GAP - tw;
            y = r.top + r.height / 2 - th / 2;
          } else {
            x = r.left + r.width / 2 - tw / 2;
            y =
              r.bottom + PAD + GAP + th <= vh - safe.b - 8
                ? r.bottom + PAD + GAP
                : r.top - PAD - GAP - th;
          }
          tip.style.left = `${Math.round(Math.min(vw - safe.r - tw - 8, Math.max(safe.l + 8, x)))}px`;
          tip.style.top = `${Math.round(Math.min(vh - safe.b - th - 8, Math.max(safe.t + 8, y)))}px`;
        } else {
          spot.hidden = true;
          shade.hidden = false;
          tip.style.width = '';
          tip.style.left = `${Math.round((vw - tip.offsetWidth) / 2)}px`;
          tip.style.top = `${Math.round((vh - tip.offsetHeight) / 2)}px`;
        }
        if (s.next === 'ok') ok.focus({ preventScroll: true });
      }
    }
    // Follow the screen: layouts settle, the phone turns, screens change.
    frame = requestAnimationFrame(place);
  }

  ok.addEventListener('click', advance);
  skip.addEventListener('click', stop);

  return {
    start() {
      step = -1;
      document.addEventListener('click', guard, true);
      advance();
    },
    stop() {
      if (step >= 0) stop();
    },
    get active() {
      return step >= 0;
    },
  };
}
