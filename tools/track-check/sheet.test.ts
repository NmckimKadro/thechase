/**
 * Every track's outline as the 3D race drives it, on one sheet: turns in red,
 * the start line, each turn's radius and banking. For checking a track against
 * its real venue. `SHEET=/tmp/tracks.svg npx vitest run tools/track-check --silent=false`
 */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ALL_TRACKS } from '../../src/data/tracks';
import { chaseTrack, pos } from '../../src/chase/sim';

it('track sheet', () => {
  const cols = 5;
  const cell = 300;
  const parts: string[] = [];
  ALL_TRACKS.forEach((track, k) => {
    const t = chaseTrack(track);
    const pts = Array.from({ length: 400 }, (_, i) => pos(t, (i / 400) * t.len, 0));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const sc = (cell - 70) / Math.max(x1 - x0, y1 - y0);
    const ox = (k % cols) * cell + 35 + (cell - 70 - (x1 - x0) * sc) / 2;
    const oy = Math.floor(k / cols) * cell + 50 + (cell - 70 - (y1 - y0) * sc) / 2;
    const P = (p: { x: number; y: number }) =>
      `${(ox + (p.x - x0) * sc).toFixed(1)},${(oy + (y1 - p.y) * sc).toFixed(1)}`;
    const line = (a: number, b: number, col: string, w: number) => {
      const q: string[] = [];
      for (let s = a; s <= b; s += 2) q.push(P(pos(t, s, 0)));
      return `<polyline points="${q.join(' ')}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
    };
    parts.push(line(0, t.len, '#333', 4));
    t.turns.forEach((u, i) => {
      parts.push(line(u.s0, u.s1, '#d22', 5));
      const m = P(pos(t, (u.s0 + u.s1) / 2, t.out * 22));
      const [mx, my] = m.split(',');
      parts.push(
        `<text x="${mx}" y="${my}" font-size="11" fill="#d22" text-anchor="middle">${i + 1}: ${u.r.toFixed(0)} ${t.turnBanks[i] ?? 0}°</text>`,
      );
    });
    const a = P(pos(t, t.sf, -12));
    const b = P(pos(t, t.sf, 12));
    parts.push(`<polyline points="${a} ${b}" stroke="#0a0" stroke-width="4"/>`);
    // Which way round: an arrow a little past the line.
    const c = P(pos(t, t.sf + 40, 0));
    const [cx, cy] = c.split(',');
    parts.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="#0a0"/>`);
    parts.push(
      `<text x="${(k % cols) * cell + 10}" y="${Math.floor(k / cols) * cell + 20}" font-size="13" font-family="sans-serif">${track.name}</text>`,
      `<text x="${(k % cols) * cell + 10}" y="${Math.floor(k / cols) * cell + 36}" font-size="11" fill="#555" font-family="sans-serif">${track.miles} mi, lap ${t.len.toFixed(0)}, W ${t.W.toFixed(1)}, bank ${t.bank.join('/')}</text>`,
    );
  });
  const rows = Math.ceil(ALL_TRACKS.length / cols);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * cell}" style="background:#fff">${parts.join('')}</svg>`;
  writeFileSync(process.env.SHEET ?? '/tmp/track-sheet.svg', svg);
});
