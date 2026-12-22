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
 * per point, 12 bytes each, plus 12 bytes of blocked flags, all allocated
 * before the search starts: at this cap about 15 MB. A level of a couple of hundred boxes stays well inside
 * it; boxes strung out so that every one adds its own lines (thousands of
 * them, or an arrow spanning the whole board) would need gigabytes, so
 * past it there is no search and the caller draws its fallback.
 */
export const MAX_CELLS = 1 << 18;

/** First index of sorted `a` holding a value above v (or a.length). */
function above(a: readonly number[], v: number): number {
  let lo = 0, hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] > v) hi = m;
    else lo = m + 1;
  }
  return lo;
}

/** First index of sorted `a` holding v or more (or a.length). */
function atLeast(a: readonly number[], v: number): number {
  let lo = 0, hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] >= v) hi = m;
    else lo = m + 1;
  }
  return lo;
}

/** What the boxes block on a grid, one flag per point (non-zero: blocked). */
export interface Blocked {
  /** The point lies inside a box. */
  point: Int32Array;
  /** The run from point (i, j) to (i + 1, j) passes through a box. */
  across: Int32Array;
  /** The run from point (i, j) to (i, j + 1) passes through a box. */
  down: Int32Array;
}

/**
 * Every point and every run between neighbouring points that the boxes
 * block, worked out once per search so a step of A* is a lookup rather
 * than a test against every box. Each box covers a block of grid indices,
 * marked in a 2D difference array and summed once, so the cost is one
 * pass over the grid plus a binary search per box, however big the boxes.
 * The tests are those of a point strictly inside a box and of a run whose
 * extent overlaps a box's inside: touching a border is not blocked.
 */
export function blockedGrid(xs: readonly number[], ys: readonly number[], boxes: readonly Rect[]): Blocked {
  const W = xs.length, H = ys.length;
  const stride = W + 1;
  const point = new Int32Array(stride * (H + 1));
  const across = new Int32Array(stride * (H + 1));
  const down = new Int32Array(stride * (H + 1));
  const mark = (m: Int32Array, i0: number, i1: number, j0: number, j1: number) => {
    if (i0 > i1 || j0 > j1) return;
    m[j0 * stride + i0]++;
    m[j0 * stride + i1 + 1]--;
    m[(j1 + 1) * stride + i0]--;
    m[(j1 + 1) * stride + i1 + 1]++;
  };
  for (const r of boxes) {
    // Grid lines strictly inside the box, each way.
    const i0 = above(xs, r.x), i1 = atLeast(xs, r.x + r.w) - 1;
    const j0 = above(ys, r.y), j1 = atLeast(ys, r.y + r.h) - 1;
    mark(point, i0, i1, j0, j1);
    // A run between two lines overlaps the box if it starts before its far
    // side and ends after its near one.
    mark(across, Math.max(0, i0 - 1), Math.min(W - 2, i1), j0, j1);
    mark(down, i0, i1, Math.max(0, j0 - 1), Math.min(H - 2, j1));
  }
  // Sum the differences, leaving each flag at index j * W + i.
  for (const m of [point, across, down]) {
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * stride + i;
        m[k] += (i ? m[k - 1] : 0) + (j ? m[k - stride] : 0) - (i && j ? m[k - stride - 1] : 0);
      }
    }
    // Repack from stride W + 1 to W, in place: row j moves left by j.
    for (let j = 0; j < H; j++) m.copyWithin(j * W, j * stride, j * stride + W);
  }
  return { point, across, down };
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
  const blocked = blockedGrid(xs, ys, near);
  // The run a step crosses: across from the left point, down from the upper.
  const run = (i: number, j: number, nd: number) =>
    nd === 0 ? blocked.across[j * W + i] : nd === 1 ? blocked.across[j * W + i - 1]
      : nd === 2 ? blocked.down[j * W + i] : blocked.down[(j - 1) * W + i];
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
      if (!(ni === ti && nj === tj) && blocked.point[nj * W + ni]) continue;
      if (run(i, j, nd)) continue;
      const nc = c + Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]) + (nd === d ? 0 : BEND);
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
