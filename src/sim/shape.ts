/**
 * Track shapes beyond the stadium oval. A shape is a closed polygon of corner
 * points, each rounded off with its own radius (a fillet). Ovals are traced
 * counterclockwise so every turn is a left; a road course can turn both ways
 * (`dir` on each arc). That one recipe gives stadiums, tri-ovals, D-ovals,
 * eggs, paperclips, triangles, rectangles and road courses, and it always
 * closes. `pieces` turns it into straights and arcs along the lap.
 */
export interface Corner {
  x: number;
  y: number;
  /** Fillet radius at this point. */
  r: number;
}

export type Piece =
  | { kind: 'straight'; s0: number; len: number; x: number; y: number; dir: number }
  | {
      kind: 'arc';
      s0: number;
      len: number;
      r: number;
      cx: number;
      cy: number;
      /** Angle from the center to the arc's start. */
      a0: number;
      /** Which corner of the shape this arc rounds. */
      corner: number;
      /** 1 turns left (the center is on the left), -1 right. */
      dir: 1 | -1;
    };

export interface Path {
  pieces: Piece[];
  length: number;
}

/** Straights and arcs for a shape, starting at the first straight after corner 0. */
export function pieces(corners: readonly Corner[]): Path {
  const n = corners.length;
  const at = (i: number): Corner => {
    const c = corners[((i % n) + n) % n];
    if (!c) throw new Error('shape: no corners');
    return c;
  };
  // Tangent points and turn angles at each corner.
  const turns = corners.map((c, i) => {
    const p = at(i - 1);
    const q = at(i + 1);
    const din = Math.atan2(c.y - p.y, c.x - p.x);
    const dout = Math.atan2(q.y - c.y, q.x - c.x);
    let th = dout - din;
    while (th <= -Math.PI) th += 2 * Math.PI;
    while (th > Math.PI) th -= 2 * Math.PI;
    const t = c.r * Math.tan(Math.abs(th) / 2);
    return { din, dout, th, t };
  });
  const out: Piece[] = [];
  let s = 0;
  for (let k = 0; k < n; k++) {
    const i = k; // straight from corner i to corner i+1, then the arc at i+1
    const a = at(i);
    const b = at(i + 1);
    const ta = turns[i];
    const tb = turns[(i + 1) % n];
    if (!ta || !tb) throw new Error('shape: no corners');
    const edge = Math.hypot(b.x - a.x, b.y - a.y);
    const len = edge - ta.t - tb.t;
    if (len < -1e-6) throw new Error(`shape: corners ${i} and ${i + 1} overlap by ${-len}`);
    const sx = a.x + Math.cos(ta.dout) * ta.t;
    const sy = a.y + Math.sin(ta.dout) * ta.t;
    if (len > 1e-6) {
      out.push({ kind: 'straight', s0: s, len, x: sx, y: sy, dir: ta.dout });
      s += len;
    }
    // Arc at corner i+1: the center is to the left of travel for a left turn, the right for a right.
    const dir = tb.th >= 0 ? 1 : -1;
    const ex = b.x - Math.cos(tb.din) * tb.t;
    const ey = b.y - Math.sin(tb.din) * tb.t;
    const cx = ex - dir * Math.sin(tb.din) * b.r;
    const cy = ey + dir * Math.cos(tb.din) * b.r;
    const alen = b.r * Math.abs(tb.th);
    out.push({
      kind: 'arc',
      s0: s,
      len: alen,
      r: b.r,
      cx,
      cy,
      a0: Math.atan2(ey - cy, ex - cx),
      corner: (i + 1) % n,
      dir,
    });
    s += alen;
  }
  return { pieces: out, length: s };
}

/** The piece at distance `s` (wrapped). */
export function pieceAt(path: Path, s: number): Piece {
  const d = ((s % path.length) + path.length) % path.length;
  let lo = 0;
  let hi = path.pieces.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((path.pieces[mid]?.s0 ?? Infinity) <= d) lo = mid;
    else hi = mid - 1;
  }
  const p = path.pieces[lo];
  if (!p) throw new Error('shape: empty path');
  return p;
}

/** x/y of a point `offset` outside the centerline (to the right of travel) at `s`. */
export function pathPos(path: Path, s: number, offset = 0): [number, number] {
  const d = ((s % path.length) + path.length) % path.length;
  const p = pieceAt(path, d);
  const u = d - p.s0;
  if (p.kind === 'straight') {
    const x = p.x + Math.cos(p.dir) * u;
    const y = p.y + Math.sin(p.dir) * u;
    return [x + Math.sin(p.dir) * offset, y - Math.cos(p.dir) * offset];
  }
  const a = p.a0 + (p.dir * u) / p.r;
  const rr = p.r + p.dir * offset;
  return [p.cx + Math.cos(a) * rr, p.cy + Math.sin(a) * rr];
}

/** Curvature (1 / radius) at `s`: 0 on straights, negative through a right turn. */
export function curvatureAt(path: Path, s: number): number {
  const p = pieceAt(path, s);
  return p.kind === 'arc' ? p.dir / p.r : 0;
}

/** Scale a shape so its lap is `length` long. */
export function scaleTo(corners: readonly Corner[], length: number): Corner[] {
  const k = length / pieces(corners).length;
  return corners.map((c) => ({ x: c.x * k, y: c.y * k, r: c.r * k }));
}
