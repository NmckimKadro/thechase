/**
 * The player's paint scheme: car number, three colors, a pattern and an
 * invented sponsor mark. Pure data, saved with the settings and checked field
 * by field on load. The car's identity in the sim and the career stays
 * `PLAYER.number`; the painted number is what the screen shows (see
 * `carNumber` in roster.ts).
 */
import type { SponsorMark } from './roster';

/** How the trim color is laid over the body. */
export type PaintPattern = 'stripe' | 'twin' | 'roof' | 'plain';

export interface Paint {
  /** One or two digits, shown on the doors, roof and bumper. */
  number: string;
  /** Body color. */
  body: string;
  /** Stripes, spoiler and the bumper band. */
  trim: string;
  /** The number and the sponsor mark. */
  numberColor: string;
  pattern: PaintPattern;
  mark: SponsorMark;
}

/** Car paint, picked to read at a glance on the track and against each other. */
export const PAINT_COLORS: readonly string[] = [
  '#e8332a', // race red
  '#ff8a00', // orange
  '#f2c230', // gold
  '#2bb673', // green
  '#00a6c8', // teal
  '#1f6feb', // blue
  '#7a3cff', // purple
  '#ff4fa3', // pink
  '#f1f0ea', // white
  '#2a2d31', // black
];

export const PATTERNS: readonly { id: PaintPattern; label: string }[] = [
  { id: 'stripe', label: 'Stripe' },
  { id: 'twin', label: 'Twin' },
  { id: 'roof', label: 'Roof' },
  { id: 'plain', label: 'Plain' },
];

export const MARKS: readonly SponsorMark[] = [
  'chevron',
  'stripe',
  'bars',
  'split',
  'dot',
  'ring',
  'diamond',
];

export function defaultPaint(): Paint {
  return {
    number: '88',
    body: '#e8332a',
    trim: '#f1f0ea',
    numberColor: '#e8332a',
    pattern: 'stripe',
    mark: 'chevron',
  };
}

/** A paint scheme from saved data, falling back to the default field by field. */
export function readPaint(raw: unknown): Paint {
  const out = defaultPaint();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (typeof r.number === 'string' && /^\d{1,2}$/.test(r.number)) out.number = r.number;
  for (const key of ['body', 'trim', 'numberColor'] as const) {
    const v = r[key];
    if (typeof v === 'string' && PAINT_COLORS.includes(v)) out[key] = v;
  }
  const pattern = PATTERNS.find((p) => p.id === r.pattern);
  if (pattern) out.pattern = pattern.id;
  const mark = MARKS.find((m) => m === r.mark);
  if (mark) out.mark = mark;
  return out;
}

/** The next car number up or down, 0 to 99, skipping numbers other cars run. */
export function stepNumber(num: string, dir: 1 | -1, taken: ReadonlySet<string>): string {
  let n = Number(num);
  for (let i = 0; i < 100; i++) {
    n = (n + dir + 100) % 100;
    if (!taken.has(String(n))) return String(n);
  }
  return num;
}
