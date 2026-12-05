/**
 * The paint shop card: car number, body, trim and number colors, a pattern
 * and a sponsor mark, with the car drawn live from behind and from the side.
 * Edits a copy of the paint and hands it back through `onChange` on every
 * tap, so the game can save it and repaint the car straight away.
 */
import { MARKS, PAINT_COLORS, PATTERNS, stepNumber, type Paint } from '../data/paint';
import { activeBody } from '../data/roster';
import { drawMarkIcon, drawPreview, type Livery } from '../render/cars';
import { color } from '../ui/tokens';

type ColorSlot = 'body' | 'trim' | 'numberColor';

const SLOTS: readonly { id: ColorSlot; label: string }[] = [
  { id: 'body', label: 'Body' },
  { id: 'trim', label: 'Trim' },
  { id: 'numberColor', label: 'Number' },
];

const COLOR_NAMES = [
  'Red',
  'Orange',
  'Gold',
  'Green',
  'Teal',
  'Blue',
  'Purple',
  'Pink',
  'White',
  'Black',
];

const MARK_NAMES: Record<string, string> = {
  chevron: 'Chevron',
  stripe: 'Bar',
  bars: 'Bars',
  split: 'Split',
  dot: 'Dot',
  ring: 'Ring',
  diamond: 'Diamond',
};

export interface PaintActions {
  change(paint: Paint): void;
  done(): void;
  /** Car numbers drivers in the current series run. */
  taken(): ReadonlySet<string>;
}

export function liveryOf(p: Paint): Livery {
  return {
    primary: p.body,
    secondary: p.trim,
    accent: p.numberColor,
    pattern: p.pattern,
    mark: p.mark,
  };
}

function h(tag: string, cls: string, ...kids: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}

function press(b: HTMLElement, on: boolean) {
  b.setAttribute('aria-pressed', String(on));
}

export function createPaintView(card: HTMLElement, actions: PaintActions) {
  let paint: Paint;
  let slot: ColorSlot = 'body';

  const rear = document.createElement('canvas');
  const side = document.createElement('canvas');
  const rearFrame = h('div', 'paint-car', rear);
  const sideFrame = h('div', 'paint-car', side);
  rearFrame.setAttribute('aria-hidden', 'true');
  sideFrame.setAttribute('aria-hidden', 'true');

  const numText = h('b', 'paint-num px');
  const stepper = (dir: 1 | -1, label: string) => {
    const b = h('button', 'step px', dir > 0 ? '+' : '−');
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () =>
      set({ number: stepNumber(paint.number, dir, actions.taken()) }),
    );
    return b;
  };

  const slotSeg = h('div', 'seg three compact paint-slots');
  slotSeg.setAttribute('role', 'group');
  slotSeg.setAttribute('aria-label', 'Which color');
  const slotBtns = SLOTS.map((s) => {
    const b = h('button', '', h('b', 'px', s.label));
    b.addEventListener('click', () => {
      slot = s.id;
      draw();
    });
    slotSeg.append(b);
    return b;
  });

  const swatches = h('div', 'swatches');
  swatches.setAttribute('role', 'group');
  swatches.setAttribute('aria-label', 'Colors');
  const swatchBtns = PAINT_COLORS.map((c, i) => {
    const b = h('button', 'swatch');
    b.style.backgroundColor = c;
    b.setAttribute('aria-label', COLOR_NAMES[i] ?? c);
    b.addEventListener('click', () => set({ [slot]: c }));
    swatches.append(b);
    return b;
  });

  const patternSeg = h('div', 'seg four compact');
  patternSeg.setAttribute('role', 'group');
  patternSeg.setAttribute('aria-label', 'Pattern');
  const patternBtns = PATTERNS.map((p) => {
    const b = h('button', '', h('b', 'px', p.label));
    b.addEventListener('click', () => set({ pattern: p.id }));
    patternSeg.append(b);
    return b;
  });

  const marks = h('div', 'marks');
  marks.setAttribute('role', 'group');
  marks.setAttribute('aria-label', 'Sponsor mark');
  const markBtns = MARKS.map((m) => {
    const c = document.createElement('canvas');
    c.width = 72;
    c.height = 48;
    const b = h('button', 'mark', c);
    b.setAttribute('aria-label', MARK_NAMES[m] ?? m);
    b.addEventListener('click', () => set({ mark: m }));
    marks.append(b);
    return { b, c, m };
  });

  const done = h('button', 'go px', 'Done');
  done.addEventListener('click', actions.done);

  card.append(
    h('div', 'paint-show', h('h2', 'px', 'Paint shop'), rearFrame, sideFrame, done),
    h(
      'div',
      'paint-controls',
      h(
        'div',
        'paint-row',
        h('span', 'paint-label', 'Number'),
        h('div', 'stepper', stepper(-1, 'Lower number'), numText, stepper(1, 'Higher number')),
      ),
      slotSeg,
      swatches,
      patternSeg,
      marks,
    ),
  );

  function set(change: Partial<Paint>) {
    paint = { ...paint, ...change };
    actions.change(paint);
    draw();
  }

  function sizeCanvas(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
    // The frame sets the size; the canvas only matches it.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const hh = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== hh) {
      c.width = w;
      c.height = hh;
    }
    const g = c.getContext('2d');
    g?.clearRect(0, 0, w, hh);
    return g;
  }

  function draw() {
    numText.textContent = paint.number;
    SLOTS.forEach((s, i) => {
      const b = slotBtns[i];
      if (b) press(b, s.id === slot);
    });
    swatchBtns.forEach((b, i) => press(b, PAINT_COLORS[i] === paint[slot]));
    PATTERNS.forEach((p, i) => {
      const b = patternBtns[i];
      if (b) press(b, p.id === paint.pattern);
    });
    for (const { b, c, m } of markBtns) {
      press(b, m === paint.mark);
      const g = c.getContext('2d');
      if (!g) continue;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = paint.trim;
      g.beginPath();
      g.roundRect(6, 8, c.width - 12, c.height - 16, 8);
      g.fill();
      drawMarkIcon(g, m, c.width, c.height, paint.numberColor);
    }
    const lv = liveryOf(paint);
    for (const [c, S] of [
      [rear, 0],
      [side, 48],
    ] as const) {
      const g = sizeCanvas(c);
      if (!g) continue;
      g.fillStyle = color.surfaceSunk;
      g.fillRect(0, 0, c.width, c.height);
      drawPreview(g, c.width, c.height, lv, paint.number, S, activeBody());
    }
  }

  return {
    open(current: Paint) {
      paint = { ...current };
      slot = 'body';
      card.hidden = false;
      draw();
      done.focus({ preventScroll: true });
    },
  };
}
