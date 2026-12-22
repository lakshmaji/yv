// A* over the sparse grid an orthogonal arrow is routed on: lines at every
// box's edges pushed out by the margin, inside a window round the two boxes.
// render/route.ts decides the window and what to do when there is no way.
import { inflate, overlaps, type Point, type Rect } from './geometry';

/** Clearance kept between a path and any box it passes. */
export const MARGIN = 16;
/** What one bend costs, in pixels of extra length. */
export const BEND = 40;
/**
 * The most grid points one search may cover. Its state is four directions
 * per point, 12 bytes each, allocated before the search starts: at this
 * cap about 12 MB. A level of a couple of hundred boxes stays well inside
 * it; boxes strung out so that every one adds its own lines (thousands of
 * them, or an arrow spanning the whole board) would need gigabytes, so
 * past it there is no search and the caller draws its fallback.
 */
export const MAX_CELLS = 1 << 18;

/** Does the axis-aligned segment p→q pass through the inside of r? */
function cuts(r: Rect, p: Point, q: Point): boolean {
  const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x);
  const y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
  return x0 < r.x + r.w && x1 > r.x && y0 < r.y + r.h && y1 > r.y;
}

/** A small binary heap keyed by cost; A* needs nothing more. */
class Heap {
  private items: { k: number; v: number }[] = [];
  get size() { return this.items.length; }
  push(k: number, v: number) {
    const a = this.items;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].k <= a[i].k) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0].v;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].k < a[m].k) m = l;
        if (r < a.length && a[r].k < a[m].k) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** Right, left, down, up: a state's direction indexes this; d ^ 1 is its reverse. */
export const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

/**
 * A* from s to t over the grid made by every box's edges pushed out by the
 * margin, inside `window`. Returns the bends, s and t included, or null when
 * the boxes leave no way through or the grid is past MAX_CELLS.
 */
export function search(s: Point, sDir: number, t: Point, tDir: number, blocks: readonly Rect[], window: Rect): Point[] | null {
  const xsSet = new Set([s.x, t.x, window.x, window.x + window.w]);
  const ysSet = new Set([s.y, t.y, window.y, window.y + window.h]);
  for (const b of blocks) {
    const r = inflate(b, MARGIN / 2);
    if (!overlaps(r, window)) continue;
    xsSet.add(r.x - MARGIN / 2).add(r.x + r.w + MARGIN / 2);
    ysSet.add(r.y - MARGIN / 2).add(r.y + r.h + MARGIN / 2);
  }
  const xs = [...xsSet].filter((x) => x >= window.x && x <= window.x + window.w).sort((a, b) => a - b);
  const ys = [...ysSet].filter((y) => y >= window.y && y <= window.y + window.h).sort((a, b) => a - b);
  const near = blocks.map((b) => inflate(b, MARGIN / 2)).filter((r) => overlaps(r, window));

  const W = xs.length, H = ys.length;
  if (W * H > MAX_CELLS) return null;
  const xi = new Map(xs.map((x, i) => [x, i] as const));
  const yi = new Map(ys.map((y, i) => [y, i] as const));
  const si = xi.get(s.x), sj = yi.get(s.y), ti = xi.get(t.x), tj = yi.get(t.y);
  if (si === undefined || sj === undefined || ti === undefined || tj === undefined) return null;

  const pt = (i: number, j: number): Point => ({ x: xs[i], y: ys[j] });
  const inside = (p: Point) => near.some((r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h);
  // State: cell and the direction we arrived in, so a bend can be charged.
  const id = (i: number, j: number, d: number) => (j * W + i) * 4 + d;
  const cost = new Float64Array(W * H * 4).fill(Infinity);
  const prev = new Int32Array(W * H * 4).fill(-1);
  const h = (i: number, j: number) => Math.abs(xs[i] - t.x) + Math.abs(ys[j] - t.y);
  const heap = new Heap();
  const start = id(si, sj, sDir);
  cost[start] = 0;
  heap.push(h(si, sj), start);
  // Arriving at t heading into the target box is free; any other way is a bend.
  const want = tDir ^ 1;
  let best = -1;
  let bestCost = Infinity;

  while (heap.size) {
    const cur = heap.pop();
    const d = cur % 4;
    const cell = (cur - d) / 4;
    const i = cell % W, j = (cell - i) / W;
    const c = cost[cur];
    if (c + h(i, j) >= bestCost) break;
    if (i === ti && j === tj) {
      const total = c + (d === want ? 0 : BEND);
      if (total < bestCost) { bestCost = total; best = cur; }
      continue;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d ^ 1)) continue; // no doubling back
      const ni: number = i + DIRS[nd].x;
      const nj: number = j + DIRS[nd].y;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const a = pt(i, j), b = pt(ni, nj);
      if (!(ni === ti && nj === tj) && inside(b)) continue;
      if (near.some((r) => cuts(r, a, b))) continue;
      const nc = c + Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + (nd === d ? 0 : BEND);
      const n = id(ni, nj, nd);
      if (nc < cost[n]) {
        cost[n] = nc;
        prev[n] = cur;
        heap.push(nc + h(ni, nj), n);
      }
    }
  }
  if (best < 0) return null;
  const out: Point[] = [];
  for (let k = best; k >= 0; k = prev[k]) {
    const cell = (k - (k % 4)) / 4;
    const i = cell % W;
    out.push(pt(i, (cell - i) / W));
  }
  return out.reverse();
}
