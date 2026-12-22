// The path an arrow takes between two boxes. Every style returns a polyline,
// so painting, the arrowhead, the label and a packet in flight all work the
// same way whatever the board chose:
//
//   straight    border to border, the way the board has always drawn.
//   orthogonal  horizontal and vertical runs that go round the boxes between,
//               found by A* over a sparse grid built from the boxes' edges,
//               with a cost per bend so the path does not zig-zag.
//   curved      a cubic Bézier leaving and entering square to the box sides,
//               sampled into points.
//
// An arrow may take its own shape (a relation's `edgeStyle`) instead of the
// board's; routeAll's style is the default for the rest.
//
// An arrow the user has drawn by hand (a relation's `route`) keeps the ends
// they pinned and passes through their corners, in every style, and nothing
// moves it out of the way of anything else: render/connector.ts is the
// editing half.
//
// For the two bending styles an arrow leaves from the side that faces the
// other box, and several arrows on one side are spread along it, so a box
// with many neighbours does not grow a single fat bundle at its midpoint.
//
// The scene is rebuilt every animation frame during a replay, and routing a
// hundred arrows round a hundred boxes is not free, so routeAll caches by the
// geometry it was given: same boxes, same arrows, same answer.
import type { BoardPort, BoardRoute, EdgeStyle } from '../../types';
import { center, exitPoint, type Point, type Rect } from './geometry';

/** Clearance kept between a path and any box it passes. */
export const MARGIN = 16;
/** What one bend costs, in pixels of extra length. */
export const BEND = 40;

export type Side = 'left' | 'right' | 'top' | 'bottom';

export interface RouteEdge {
  key: string;
  from: string;
  to: string;
  a: Rect;
  b: Rect;
  /** How the user drew it: pinned ends and corners (offsets from midpointOf(a, b)). */
  route?: BoardRoute;
  /** Its own shape, instead of the board's. */
  style?: EdgeStyle;
}

/** What a route's corners are measured from: halfway between the two boxes' centres. */
export function midpointOf(a: Rect, b: Rect): Point {
  const p = center(a), q = center(b);
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
}

/** The corners of a hand-drawn route, where they are on the board. */
export function viaOf(e: Pick<RouteEdge, 'a' | 'b' | 'route'>): Point[] {
  const via = e.route?.via;
  if (!via?.length) return [];
  const m = midpointOf(e.a, e.b);
  return via.map((p) => ({ x: m.x + p.x, y: m.y + p.y }));
}

/** The side of r a point on (or near) its border belongs to, and how far along. */
export function portAt(r: Rect, p: Point): BoardPort {
  // Distance to each side as a segment, not a line: a point off to the
  // right of the box, a little above its middle, belongs to the right side.
  const cx = Math.min(Math.max(p.x, r.x), r.x + r.w), cy = Math.min(Math.max(p.y, r.y), r.y + r.h);
  const d: [Side, number][] = [
    ['left', Math.hypot(p.x - r.x, p.y - cy)], ['right', Math.hypot(p.x - (r.x + r.w), p.y - cy)],
    ['top', Math.hypot(p.x - cx, p.y - r.y)], ['bottom', Math.hypot(p.x - cx, p.y - (r.y + r.h))],
  ];
  const side = d.reduce((m, x) => (x[1] < m[1] ? x : m))[0];
  const along = side === 'left' || side === 'right' ? (r.h ? (p.y - r.y) / r.h : 0.5) : (r.w ? (p.x - r.x) / r.w : 0.5);
  return { side, at: Math.round(Math.min(1, Math.max(0, along)) * 1000) / 1000 };
}

const horizontalSide = (s: Side) => s === 'left' || s === 'right';

/**
 * A hand-drawn orthogonal path through the user's corners. Corners that are
 * not square to each other get an elbow between them, turning the other way
 * from the run before, so the path leaves along its first side's axis and
 * enters the last box square to its side. It ignores boxes in its way: the
 * user put it there.
 */
export function throughOrthogonal(pa: Point, as: Side, via: readonly Point[], pb: Point, bs: Side): Point[] {
  const pts = [...via, pb];
  const out: Point[] = [pa];
  // The axis the last run took; the first leaves along its side's axis.
  let lastHorizontal = !horizontalSide(as);
  pts.forEach((q0, k) => {
    const p = out[out.length - 1];
    // Ports land on fractions of a pixel and corners are stored whole: a
    // corner within a pixel of square is square, not a one-pixel jog.
    const q = k === pts.length - 1 ? q0 : {
      x: Math.abs(q0.x - p.x) < 1 ? p.x : q0.x,
      y: Math.abs(q0.y - p.y) < 1 ? p.y : q0.y,
    };
    if (p.x !== q.x && p.y !== q.y) {
      const intoEnd = k === pts.length - 1;
      // Into the last box, the final run is square to its side.
      const verticalFirst = intoEnd ? horizontalSide(bs) : lastHorizontal;
      out.push(verticalFirst ? { x: p.x, y: q.y } : { x: q.x, y: p.y });
      lastHorizontal = !verticalFirst;
    } else if (p.x !== q.x || p.y !== q.y) {
      lastHorizontal = p.y === q.y;
    }
    out.push(q);
  });
  return simplify(out);
}

/**
 * A Catmull-Rom spline through every point, sampled, leaving and entering
 * square-ish to the box sides: a curved arrow the user has shaped.
 */
export function throughCurved(pa: Point, as: Side, via: readonly Point[], pb: Point, bs: Side, per = 12): Point[] {
  const pts = [pa, ...via, pb];
  const reachA = Math.hypot(pts[1].x - pa.x, pts[1].y - pa.y);
  const reachB = Math.hypot(pts[pts.length - 2].x - pb.x, pts[pts.length - 2].y - pb.y);
  // Phantom points behind each end pull the tangent out of the side.
  const all = [step(pa, as, -reachA), ...pts, step(pb, bs, -reachB)];
  const out: Point[] = [pa];
  for (let i = 1; i + 2 < all.length; i++) {
    const [p0, p1, p2, p3] = [all[i - 1], all[i], all[i + 1], all[i + 2]];
    for (let k = 1; k <= per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

export interface Obstacle {
  id: string;
  rect: Rect;
}

const OUT: Record<Side, Point> = {
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 },
};

/** The side of `from` that faces `to`, and the side of `to` that faces back. */
export function facingSides(from: Rect, to: Rect): [Side, Side] {
  const a = center(from);
  const b = center(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // Compare the gaps between the boxes rather than their centres, so two
  // boxes side by side but of different heights still join left to right.
  const gapX = Math.max(to.x - (from.x + from.w), from.x - (to.x + to.w));
  const gapY = Math.max(to.y - (from.y + from.h), from.y - (to.y + to.h));
  const horizontal = gapX === gapY ? Math.abs(dx) >= Math.abs(dy) : gapX > gapY;
  if (horizontal) return dx >= 0 ? ['right', 'left'] : ['left', 'right'];
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
}

/** A point on a side, `t` of the way along it (0.5 is the midpoint). */
export function portOn(r: Rect, side: Side, t = 0.5): Point {
  switch (side) {
    case 'left': return { x: r.x, y: r.y + r.h * t };
    case 'right': return { x: r.x + r.w, y: r.y + r.h * t };
    case 'top': return { x: r.x + r.w * t, y: r.y };
    case 'bottom': return { x: r.x + r.w * t, y: r.y + r.h };
  }
}

const step = (p: Point, side: Side, d: number): Point => ({ x: p.x + OUT[side].x * d, y: p.y + OUT[side].y * d });

/** Drops repeated points and points that sit on a straight run between their neighbours. */
export function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && last.x === p.x && last.y === p.y) continue;
    if (out.length >= 2) {
      const q = out[out.length - 2];
      const cross = (last.x - q.x) * (p.y - q.y) - (last.y - q.y) * (p.x - q.x);
      // In line is not enough: where a run doubles back, the turning point
      // is a corner of the drawn path and has to stay.
      const onward = (last.x - q.x) * (p.x - last.x) + (last.y - q.y) * (p.y - last.y);
      if (Math.abs(cross) < 1e-9 && onward >= 0) out.pop();
    }
    out.push(p);
  }
  return out;
}

export function pathLength(points: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < points.length; i++) n += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return n;
}

/** The point `t` (0..1) of the way along a path by length. */
export function pointAlong(points: readonly Point[], t: number): Point {
  if (!points.length) return { x: 0, y: 0 };
  if (points.length === 1 || t <= 0) return points[0];
  if (t >= 1) return points[points.length - 1];
  let left = pathLength(points) * t;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len && len > 0) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return points[points.length - 1];
}

const inflate = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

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

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const dirOf = (s: Side) => DIRS.findIndex((d) => d.x === OUT[s].x && d.y === OUT[s].y);

/**
 * A* from s to t over the grid made by every box's edges pushed out by the
 * margin, inside `window`. Returns the bends, s and t included, or null when
 * the boxes leave no way through.
 */
function search(s: Point, sDir: number, t: Point, tDir: number, blocks: readonly Rect[], window: Rect): Point[] | null {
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

/** Two bends at most, ignoring every box: what is left when A* finds no way. */
function elbow(p: Point, ps: Side, q: Point): Point[] {
  if (ps === 'left' || ps === 'right') {
    const mx = (p.x + q.x) / 2;
    return [p, { x: mx, y: p.y }, { x: mx, y: q.y }, q];
  }
  const my = (p.y + q.y) / 2;
  return [p, { x: p.x, y: my }, { x: q.x, y: my }, q];
}

export function orthogonal(a: Rect, as: Side, pa: Point, b: Rect, bs: Side, pb: Point, blocks: readonly Rect[]): Point[] {
  const s = step(pa, as, MARGIN);
  const t = step(pb, bs, MARGIN);
  const box = {
    x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
    w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x),
    h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y),
  };
  // Look near the two boxes first; widen only if that is boxed in.
  const tight = inflate(box, 6 * MARGIN);
  const wide = inflate(blocks.reduce((u, r) => {
    const x = Math.min(u.x, r.x), y = Math.min(u.y, r.y);
    return { x, y, w: Math.max(u.x + u.w, r.x + r.w) - x, h: Math.max(u.y + u.h, r.y + r.h) - y };
  }, box), 2 * MARGIN);
  const mid = search(s, dirOf(as), t, dirOf(bs), blocks, tight) ?? search(s, dirOf(as), t, dirOf(bs), blocks, wide);
  return simplify([pa, ...(mid ?? elbow(s, as, t)), pb]);
}

/** A cubic Bézier leaving square to each side, sampled into `n` segments. */
export function curved(pa: Point, as: Side, pb: Point, bs: Side, n = 20): Point[] {
  const reach = Math.max(40, Math.hypot(pb.x - pa.x, pb.y - pa.y) * 0.4);
  const c1 = step(pa, as, reach);
  const c2 = step(pb, bs, reach);
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push({
      x: u * u * u * pa.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * pb.x,
      y: u * u * u * pa.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * pb.y,
    });
  }
  return out;
}

/**
 * Where each end of each arrow attaches: the side facing the other box, and
 * with several arrows on one side, spread along it in the order of what they
 * point at, so they do not cross on the way out.
 */
export function assignPorts(edges: readonly RouteEdge[]): Map<string, { as: Side; pa: Point; bs: Side; pb: Point }> {
  type End = { key: string; end: 'a' | 'b'; rect: Rect; other: Point; side: Side; node: string };
  const ends: End[] = [];
  for (const e of edges) {
    const [as, bs] = facingSides(e.a, e.b);
    // An end the user pinned stays where they put it and takes no room.
    if (!e.route?.from) ends.push({ key: e.key, end: 'a', rect: e.a, other: center(e.b), side: as, node: e.from });
    if (!e.route?.to) ends.push({ key: e.key, end: 'b', rect: e.b, other: center(e.a), side: bs, node: e.to });
  }
  const groups = new Map<string, End[]>();
  for (const x of ends) {
    const g = `${x.node}\u0000${x.side}`;
    groups.set(g, [...(groups.get(g) ?? []), x]);
  }
  const at = new Map<string, Point>();
  for (const g of groups.values()) {
    const along = (x: End) => (x.side === 'left' || x.side === 'right' ? x.other.y : x.other.x);
    g.sort((p, q) => along(p) - along(q) || (p.key < q.key ? -1 : 1));
    g.forEach((x, i) => at.set(`${x.key}\u0000${x.end}`, portOn(x.rect, x.side, (i + 1) / (g.length + 1))));
  }
  const out = new Map<string, { as: Side; pa: Point; bs: Side; pb: Point }>();
  for (const e of edges) {
    const [fa, fb] = facingSides(e.a, e.b);
    const from = e.route?.from, to = e.route?.to;
    out.set(e.key, {
      as: from?.side ?? fa, pa: from ? portOn(e.a, from.side, from.at) : at.get(`${e.key}\u0000a`)!,
      bs: to?.side ?? fb, pb: to ? portOn(e.b, to.side, to.at) : at.get(`${e.key}\u0000b`)!,
    });
  }
  return out;
}

function routeUncached(board: EdgeStyle, edges: readonly RouteEdge[], obstacles: readonly Obstacle[]): Map<string, Point[]> {
  const out = new Map<string, Point[]>();
  const ports = assignPorts(edges);
  // Only automatic orthogonal runs are spread apart; every other arrow stays
  // put. An arrow with a pinned end was drawn by the user even without
  // corners: its path is still found round the boxes, but never spread.
  const fixed = new Set<string>();
  for (const e of edges) {
    const style = e.style ?? board;
    if (style !== 'orthogonal' || e.route?.from || e.route?.to) fixed.add(e.key);
    const p = ports.get(e.key)!;
    const via = viaOf(e);
    if (via.length) {
      // Unpinned straight and curved ends leave toward the nearest corner.
      const pa = e.route?.from ? p.pa : exitPoint(e.a, via[0]);
      const pb = e.route?.to ? p.pb : exitPoint(e.b, via[via.length - 1]);
      const as = e.route?.from ? p.as : portAt(e.a, pa).side;
      const bs = e.route?.to ? p.bs : portAt(e.b, pb).side;
      if (style === 'straight') out.set(e.key, [pa, ...via, pb]);
      else if (style === 'curved') out.set(e.key, throughCurved(pa, as, via, pb, bs));
      else out.set(e.key, throughOrthogonal(p.pa, p.as, via, p.pb, p.bs));
      fixed.add(e.key);
      continue;
    }
    if (style === 'straight') {
      const pa = e.route?.from ? p.pa : exitPoint(e.a, e.route?.to ? p.pb : center(e.b));
      const pb = e.route?.to ? p.pb : exitPoint(e.b, e.route?.from ? p.pa : center(e.a));
      out.set(e.key, [pa, pb]);
      continue;
    }
    if (style === 'curved') {
      out.set(e.key, curved(p.pa, p.as, p.pb, p.bs));
      continue;
    }
    // Nothing that holds one of the arrow's ends is in its way (an icon-style
    // box is bigger than the icon the arrow meets), but the ends themselves
    // are: an arrow pinned to the far side of its target goes round it, not
    // through it.
    const blocks = [
      ...obstacles
        .filter((o) => o.id !== e.from && o.id !== e.to)
        .map((o) => o.rect)
        .filter((r) => !overlaps(r, e.a) && !overlaps(r, e.b)),
      e.a, e.b,
    ];
    out.set(e.key, orthogonal(e.a, p.as, p.pa, e.b, p.bs, p.pb, blocks));
  }
  return fixed.size < edges.length ? nudge(out, fixed) : out;
}

/** Gap between neighbouring runs that would otherwise lie on one line. */
export const LANE = 5;

/**
 * Orthogonal paths are found on a shared grid, so two arrows heading the
 * same way often take the very same line for a stretch and read as one.
 * This spreads such runs side by side. Only inner runs move — never the
 * first or last, which meet a box at a port — and moving a run sideways
 * just stretches the runs either side of it, which are square to it, so
 * every path stays horizontal and vertical. No run moves further than
 * MARGIN / 2, the clearance search() keeps from every box (a run may lie on
 * a box inflated by that much), so a nudged run cannot reach into the box
 * it was going round.
 */
export function nudge(routes: Map<string, Point[]>, fixed: ReadonlySet<string> = new Set()): Map<string, Point[]> {
  type Run = { key: string; i: number; lo: number; hi: number };
  const lines = new Map<string, Run[]>();
  for (const [key, ps] of routes) {
    // A path the user drew stays exactly where they put it.
    if (fixed.has(key)) continue;
    for (let i = 1; i + 2 < ps.length; i++) {
      const a = ps[i], b = ps[i + 1];
      const horizontal = a.y === b.y;
      if (!horizontal && a.x !== b.x) continue;
      const line = horizontal ? `h${a.y}` : `v${a.x}`;
      const lo = horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
      const hi = horizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
      lines.set(line, [...(lines.get(line) ?? []), { key, i, lo, hi }]);
    }
  }
  const out = new Map([...routes].map(([k, ps]) => [k, ps.map((p) => ({ ...p }))]));
  for (const [line, runs] of lines) {
    if (runs.length < 2) continue;
    runs.sort((p, q) => p.lo - q.lo || (p.key < q.key ? -1 : p.key > q.key ? 1 : p.i - q.i));
    // Clusters of runs that overlap, directly or through each other.
    const clusters: Run[][] = [];
    let end = -Infinity;
    for (const r of runs) {
      if (r.lo < end) clusters[clusters.length - 1].push(r);
      else clusters.push([r]);
      end = Math.max(end, r.hi);
    }
    for (const c of clusters) {
      if (c.length < 2) continue;
      c.sort((p, q) => (p.key < q.key ? -1 : p.key > q.key ? 1 : p.i - q.i));
      const gap = Math.min(LANE, MARGIN / (c.length - 1));
      c.forEach((r, j) => {
        const d = (j - (c.length - 1) / 2) * gap;
        const ps = out.get(r.key)!;
        const axis = line[0] === 'h' ? 'y' : 'x';
        ps[r.i][axis] += d;
        ps[r.i + 1][axis] += d;
      });
    }
  }
  return out;
}

const cache = new Map<string, Map<string, Point[]>>();
const CACHE_SIZE = 32;

const rectKey = (r: Rect) => `${r.x},${r.y},${r.w},${r.h}`;

/**
 * Routes every arrow at once (ports on a shared side depend on each other).
 * Obstacles are the boxes an arrow must go round — leaves, not the frames
 * that hold them.
 */
export function routeAll(style: EdgeStyle, edges: readonly RouteEdge[], obstacles: readonly Obstacle[]): Map<string, Point[]> {
  const key = [
    style,
    edges.map((e) => `${e.key}|${e.from}|${e.to}|${rectKey(e.a)}|${rectKey(e.b)}|${e.style ?? ''}|${e.route ? JSON.stringify(e.route) : ''}`).join(';'),
    edges.some((e) => (e.style ?? style) === 'orthogonal') ? obstacles.map((o) => `${o.id}|${rectKey(o.rect)}`).join(';') : '',
  ].join('#');
  const hit = cache.get(key);
  if (hit) {
    // Most recently used goes last, so the oldest is the one dropped.
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const routes = routeUncached(style, edges, obstacles);
  cache.set(key, routes);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return routes;
}

/** For tests: forget every cached route. */
export function clearRouteCache() {
  cache.clear();
}
