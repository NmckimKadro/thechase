import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Loads the prototype's game script headless, with the DOM stubbed out and
 * Math.random swapped for a function the test controls. It returns handles to
 * the prototype's own sim functions and state, so the port can be compared to it.
 */

export interface ProtoCar {
  s: number;
  lane: number;
  lt: number;
  v: number;
  spin: number;
  me?: boolean;
  num: string;
  pace?: number;
  pref?: number;
  tire?: number;
  meter?: number;
}

export interface Prototype {
  cars(): ProtoCar[];
  player(): ProtoCar;
  state(): string;
  stats(): { sl: number; hit: number };
  setDifficulty(d: 'rookie' | 'pro'): void;
  start(): void;
  update(dt: number): void;
  shift(d: -1 | 1): void;
  pushDown(): void;
  pushUp(): void;
  rank(c: ProtoCar): number;
  /** The harness bot's view: held input, launch timing and spacing helpers. */
  input(): { push: boolean };
  setPressedAt(t: number): void;
  aheadOf(c: ProtoCar): [ProtoCar | null, number];
  sideHit(lane: number): ProtoCar | undefined;
  finishLine(): number;
  lapLength(): number;
}

const root = resolve(import.meta.dirname, '..');

export function loadPrototype(random: () => number): Prototype {
  const html = readFileSync(resolve(root, 'prototype/index.html'), 'utf8');
  const match = /<script>([\s\S]*?)<\/script>\s*<\/body>/.exec(html);
  if (!match?.[1]) throw new Error('prototype script not found');
  let js = match[1].trim();
  js = js.slice(0, js.lastIndexOf('}')); // reopen the script's top-level block

  // Same stubs as tools/sim-harness.js.
  const mk = (): unknown =>
    new Proxy(function () {}, {
      get: (_t, k) =>
        k === 'classList'
          ? { add() {}, remove() {}, toggle() {} }
          : k === 'style'
            ? {}
            : k === 'getContext'
              ? () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
              : k === 'querySelectorAll'
                ? () => []
                : mk(),
      set: () => true,
      apply: () => mk(),
    });
  const stubs = {
    document: { getElementById: () => mk(), querySelectorAll: () => [], addEventListener() {} },
    window: { addEventListener() {}, devicePixelRatio: 1 },
    ResizeObserver: class {
      observe() {}
    },
    Path2D: class {
      moveTo() {}
      lineTo() {}
      closePath() {}
    },
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    Math: Object.assign(Object.create(Math) as Math, { random }),
  };
  const api = `
return {
  cars: () => cars, player: () => P, state: () => state, stats: () => stats,
  setDifficulty: (d) => { diff = d }, start, update, shift, pushDown, pushUp, rank,
  input: () => inp, setPressedAt: (t) => { pressT = t }, aheadOf, sideHit,
  finishLine: () => FIN, lapLength: () => TL,
};
}`;
  const names = Object.keys(stubs);
  const factory = new Function(...names, js + '\n' + api) as (...args: unknown[]) => Prototype;
  return factory(...Object.values(stubs));
}
