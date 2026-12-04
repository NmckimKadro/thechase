import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Smoke test for the frozen prototype and its balance harness. The real balance test
// (seeded races, per-difficulty targets from TUNING.md) arrives with the sim port.

interface DifficultyResult {
  avg: string;
  wins: number;
  dist: Record<string, number>;
}

const root = resolve(import.meta.dirname, '..');

describe('prototype balance harness', () => {
  it('runs headless races on both difficulties', () => {
    const races = 10;
    const out = execFileSync(
      'node',
      ['tools/sim-harness.js', 'prototype/index.html', String(races)],
      { cwd: root, encoding: 'utf8' },
    );
    const results = JSON.parse(out) as Record<string, DifficultyResult>;

    for (const difficulty of ['rookie', 'pro']) {
      const r = results[difficulty];
      if (!r) throw new Error(`no results for ${difficulty}`);
      const finishes = Object.values(r.dist).reduce((a, b) => a + b, 0);
      expect(finishes).toBe(races);
      // 10-car field; the harness scores a race that never finishes as 11th.
      expect(Number(r.avg)).toBeGreaterThanOrEqual(1);
      expect(Number(r.avg)).toBeLessThanOrEqual(10);
    }
  }, 30_000);
});
