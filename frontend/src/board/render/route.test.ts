import { beforeEach, describe, expect, it } from 'vitest';
import type { EdgeStyle } from '../../types';
import type { Point, Rect } from './geometry';
import {
  assignPorts, clearRouteCache, curved, facingSides, LANE, midpointOf, nudge, orthogonal, viaOf, pathLength, pointAlong, portAt, portOn,
  throughOrthogonal,
  routeAll, simplify, type Obstacle, type RouteEdge, type Side,
} from './route';

const box = (x: number, y: number, w = 100, h = 60): Rect => ({ x, y, w, h });

/** Every run is horizontal or vertical. */
const axisAligned = (ps: Point[]) => ps.every((p, i) => i === 0 || p.x === ps[i - 1].x || p.y === ps[i - 1].y);

/** Does any run pass through the inside of r? */
function crosses(ps: Point[], r: Rect): boolean {
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], b = ps[i];
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    if (x0 < r.x + r.w && x1 > r.x && y0 < r.y + r.h && y1 > r.y) return true;
  }
  return false;
}

beforeEach(() => clearRouteCache());

describe('facingSides', () => {
  const cases: { name: string; a: Rect; b: Rect; want: [Side, Side] }[] = [
    { name: 'b to the right', a: box(0, 0), b: box(300, 0), want: ['right', 'left'] },
    { name: 'b to the left', a: box(300, 0), b: box(0, 0), want: ['left', 'right'] },
    { name: 'b below', a: box(0, 0), b: box(0, 300), want: ['bottom', 'top'] },
    { name: 'b above', a: box(0, 300), b: box(0, 0), want: ['top', 'bottom'] },
    { name: 'wide gap beats tall centre offset', a: box(0, 0, 100, 400), b: box(300, 300), want: ['right', 'left'] },
    { name: 'diagonal with the bigger gap below', a: box(0, 0), b: box(150, 400), want: ['bottom', 'top'] },
  ];
  it.each(cases)('$name', ({ a, b, want }) => expect(facingSides(a, b)).toEqual(want));
});

describe('portOn', () => {
  const r = box(0, 0, 100, 60);
  const cases: { side: Side; t: number; want: Point }[] = [
    { side: 'left', t: 0.5, want: { x: 0, y: 30 } },
    { side: 'right', t: 0.25, want: { x: 100, y: 15 } },
    { side: 'top', t: 0.5, want: { x: 50, y: 0 } },
    { side: 'bottom', t: 0.75, want: { x: 75, y: 60 } },
  ];
  it.each(cases)('$side at $t', ({ side, t, want }) => expect(portOn(r, side, t)).toEqual(want));
});

describe('simplify', () => {
  const cases: { name: string; in: Point[]; want: Point[] }[] = [
    { name: 'empty', in: [], want: [] },
    { name: 'drops repeats', in: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 0 }], want: [{ x: 0, y: 0 }, { x: 5, y: 0 }] },
    { name: 'drops a point on a straight run', in: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 9, y: 0 }], want: [{ x: 0, y: 0 }, { x: 9, y: 0 }] },
    { name: 'keeps a bend', in: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }], want: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }] },
    {
      name: 'keeps the point where a run doubles back',
      in: [{ x: 100, y: 30 }, { x: 200, y: 30 }, { x: 150, y: 30 }, { x: 150, y: 100 }],
      want: [{ x: 100, y: 30 }, { x: 200, y: 30 }, { x: 150, y: 30 }, { x: 150, y: 100 }],
    },
  ];
  it.each(cases)('$name', (c) => expect(simplify(c.in)).toEqual(c.want));
});

describe('pathLength and pointAlong', () => {
  const L: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  it('length sums every run', () => expect(pathLength(L)).toBe(20));
  const cases: { t: number; want: Point }[] = [
    { t: -1, want: { x: 0, y: 0 } },
    { t: 0, want: { x: 0, y: 0 } },
    { t: 0.25, want: { x: 5, y: 0 } },
    { t: 0.5, want: { x: 10, y: 0 } },
    { t: 0.75, want: { x: 10, y: 5 } },
    { t: 1, want: { x: 10, y: 10 } },
    { t: 2, want: { x: 10, y: 10 } },
  ];
  it.each(cases)('t=$t', ({ t, want }) => expect(pointAlong(L, t)).toEqual(want));
  it('a single point is everywhere', () => expect(pointAlong([{ x: 3, y: 4 }], 0.5)).toEqual({ x: 3, y: 4 }));
});

describe('orthogonal', () => {
  const cases: { name: string; a: Rect; b: Rect; blocks: Rect[]; maxBends: number }[] = [
    { name: 'level neighbours: one straight run', a: box(0, 0), b: box(300, 0), blocks: [], maxBends: 0 },
    { name: 'offset neighbours: two bends', a: box(0, 0), b: box(300, 200), blocks: [], maxBends: 2 },
    { name: 'a box in the way is gone round', a: box(0, 0), b: box(500, 0), blocks: [box(220, -40, 100, 140)], maxBends: 4 },
    { name: 'a wall of boxes is gone round', a: box(0, 100), b: box(600, 100), blocks: [box(250, 0), box(250, 100), box(250, 200)], maxBends: 4 },
  ];
  it.each(cases)('$name', ({ a, b, blocks, maxBends }) => {
    const [as, bs] = facingSides(a, b);
    const pa = portOn(a, as), pb = portOn(b, bs);
    const ps = orthogonal(a, as, pa, b, bs, pb, blocks);
    expect(ps[0]).toEqual(pa);
    expect(ps[ps.length - 1]).toEqual(pb);
    expect(axisAligned(ps)).toBe(true);
    for (const r of blocks) expect(crosses(ps, r)).toBe(false);
    expect(ps.length - 2).toBeLessThanOrEqual(maxBends);
  });

  it('falls back to an elbow when boxed in', () => {
    const a = box(0, 0), b = box(400, 200);
    // A ring that leaves no way out of a.
    const ring = [box(-60, -60, 220, 30), box(-60, 90, 220, 30), box(-60, -60, 30, 180), box(130, -60, 30, 180)];
    const ps = orthogonal(a, 'right', portOn(a, 'right'), b, 'left', portOn(b, 'left'), ring);
    expect(axisAligned(ps)).toBe(true);
    expect(ps[ps.length - 1]).toEqual(portOn(b, 'left'));
  });

  it('boxes strung across the whole board: the elbow, with no search', () => {
    // Every box on its own grid lines, between two far-apart ends: a full
    // search would need (2 x 2000)^2 points, gigabytes allocated up front.
    const a = box(0, 0), b = box(300000, 300000);
    const stair = Array.from({ length: 1998 }, (_, i) => box(200 + 101 * i, 200 + 61 * i));
    const ps = orthogonal(a, 'bottom', portOn(a, 'bottom'), b, 'top', portOn(b, 'top'), [...stair, a, b]);
    expect(ps).toEqual([{ x: 50, y: 60 }, { x: 50, y: 150030 }, { x: 300050, y: 150030 }, { x: 300050, y: 300000 }]);
  });
});

describe('curved', () => {
  const pa = { x: 0, y: 0 }, pb = { x: 200, y: 100 };
  const ps = curved(pa, 'right', pb, 'left', 10);
  it('starts and ends on the ports', () => {
    expect(ps[0]).toEqual(pa);
    expect(ps[ps.length - 1]).toEqual(pb);
    expect(ps).toHaveLength(11);
  });
  it('leaves square to the side', () => {
    expect(ps[1].x).toBeGreaterThan(pa.x);
    expect(Math.abs(ps[1].y - pa.y)).toBeLessThan(Math.abs(ps[1].x - pa.x));
  });
  it('enters square to the side', () => {
    const q = ps[ps.length - 2];
    expect(q.x).toBeLessThan(pb.x);
    expect(Math.abs(q.y - pb.y)).toBeLessThan(Math.abs(q.x - pb.x));
  });
});

describe('assignPorts', () => {
  it('spreads arrows sharing a side in the order of what they point at', () => {
    const hub = box(0, 100, 100, 90);
    const edges: RouteEdge[] = [
      { key: 'low', from: 'hub', to: 'c', a: hub, b: box(400, 400) },
      { key: 'high', from: 'hub', to: 'a', a: hub, b: box(400, -200) },
      { key: 'mid', from: 'hub', to: 'b', a: hub, b: box(400, 115) },
    ];
    const p = assignPorts(edges);
    expect(p.get('high')!.pa).toEqual({ x: 100, y: 100 + 90 * 0.25 });
    expect(p.get('mid')!.pa).toEqual({ x: 100, y: 100 + 90 * 0.5 });
    expect(p.get('low')!.pa).toEqual({ x: 100, y: 100 + 90 * 0.75 });
  });
  it('a lone arrow attaches at the midpoint', () => {
    const p = assignPorts([{ key: 'e', from: 'x', to: 'y', a: box(0, 0), b: box(300, 0) }]);
    expect(p.get('e')).toEqual({ as: 'right', pa: { x: 100, y: 30 }, bs: 'left', pb: { x: 300, y: 30 } });
  });
});

describe('routeAll', () => {
  const a = box(0, 0), b = box(500, 200), mid = box(250, 80, 100, 100);
  const edges: RouteEdge[] = [{ key: 'e', from: 'a', to: 'b', a, b }];
  const obstacles: Obstacle[] = [{ id: 'a', rect: a }, { id: 'b', rect: b }, { id: 'm', rect: mid }];

  const cases: { style: EdgeStyle; check: (ps: Point[]) => void }[] = [
    { style: 'straight', check: (ps) => expect(ps).toHaveLength(2) },
    { style: 'orthogonal', check: (ps) => { expect(axisAligned(ps)).toBe(true); expect(crosses(ps, mid)).toBe(false); } },
    { style: 'curved', check: (ps) => expect(ps.length).toBeGreaterThan(2) },
  ];
  it.each(cases)('$style', ({ style, check }) => {
    const ps = routeAll(style, edges, obstacles).get('e')!;
    check(ps);
    // Every path starts on a's border and ends on b's.
    const onBorder = (p: Point, r: Rect) =>
      (p.x === r.x || p.x === r.x + r.w || p.y === r.y || p.y === r.y + r.h) &&
      p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    expect(onBorder(ps[0], a)).toBe(true);
    expect(onBorder(ps[ps.length - 1], b)).toBe(true);
  });

  it('the same geometry is routed once', () => {
    const first = routeAll('orthogonal', edges, obstacles);
    const again = routeAll('orthogonal', edges.map((e) => ({ ...e })), obstacles.map((o) => ({ ...o })));
    expect(again).toBe(first);
  });

  it('moved geometry is routed again', () => {
    const first = routeAll('orthogonal', edges, obstacles);
    const moved = routeAll('orthogonal', [{ ...edges[0], b: box(500, 260) }], obstacles);
    expect(moved).not.toBe(first);
  });

  it('an arrow ignores a box that holds one of its ends', () => {
    // An icon-style card: the arrow meets the icon, which sits inside the card.
    const icon = box(18, 2, 64, 64), card = box(0, 0, 100, 110);
    const r = routeAll('orthogonal', [{ key: 'e', from: 'x', to: 'y', a: icon, b: box(400, 2, 64, 64) }],
      [{ id: 'card', rect: card }]).get('e')!;
    expect(r[0]).toEqual({ x: 82, y: 34 });
    expect(r).toHaveLength(2);
  });

  it('an arrow pinned to the far side of its target goes round it, not through it', () => {
    const a = box(0, 0), b = box(400, 0);
    const right = { side: 'right' as const, at: 0.5 };
    const r = routeAll('orthogonal', [{ key: 'e', from: 'a', to: 'b', a, b, route: { from: right, to: right } }], []).get('e')!;
    expect(r[0]).toEqual({ x: 100, y: 30 });
    expect(r[r.length - 1]).toEqual({ x: 500, y: 30 });
    const through = (rect: Rect, p: Point, q: Point) =>
      Math.min(p.x, q.x) < rect.x + rect.w && Math.max(p.x, q.x) > rect.x &&
      Math.min(p.y, q.y) < rect.y + rect.h && Math.max(p.y, q.y) > rect.y;
    for (let i = 1; i < r.length; i++) {
      expect(through(a, r[i - 1], r[i])).toBe(false);
      expect(through(b, r[i - 1], r[i])).toBe(false);
    }
  });

  it('routes a hundred arrows round a hundred boxes quickly', () => {
    const boxes: Obstacle[] = [];
    for (let i = 0; i < 100; i++) boxes.push({ id: `n${i}`, rect: box((i % 10) * 260, Math.floor(i / 10) * 170) });
    const many: RouteEdge[] = [];
    for (let i = 0; i < 100; i++) {
      const j = (i * 37 + 11) % 100;
      if (i !== j) many.push({ key: `e${i}`, from: `n${i}`, to: `n${j}`, a: boxes[i].rect, b: boxes[j].rect });
    }
    const t0 = performance.now();
    const routes = routeAll('orthogonal', many, boxes);
    expect(performance.now() - t0).toBeLessThan(3000);
    for (const e of many) {
      const ps = routes.get(e.key)!;
      expect(axisAligned(ps)).toBe(true);
    }
  });
});

describe('an arrow with its own shape', () => {
  const a = box(0, 0), b = box(500, 200), mid = box(250, 80, 100, 100);
  const obstacles: Obstacle[] = [{ id: 'a', rect: a }, { id: 'b', rect: b }, { id: 'm', rect: mid }];
  const cases: { name: string; board: EdgeStyle; own?: EdgeStyle; check: (ps: Point[]) => void }[] = [
    { name: 'curved on an orthogonal board', board: 'orthogonal', own: 'curved', check: (ps) => { expect(ps.length).toBeGreaterThan(2); expect(axisAligned(ps)).toBe(false); } },
    { name: 'orthogonal on a straight board', board: 'straight', own: 'orthogonal', check: (ps) => { expect(axisAligned(ps)).toBe(true); expect(crosses(ps, mid)).toBe(false); } },
    { name: 'straight on a curved board', board: 'curved', own: 'straight', check: (ps) => expect(ps).toHaveLength(2) },
    { name: 'none: the board\'s', board: 'curved', check: (ps) => expect(ps.length).toBeGreaterThan(2) },
  ];
  it.each(cases)('$name', ({ board, own, check }) => {
    const e: RouteEdge = { key: 'e', from: 'a', to: 'b', a, b, ...(own ? { style: own } : {}) };
    // A plain neighbour keeps the board's shape.
    const plain: RouteEdge = { key: 'p', from: 'a', to: 'b', a: box(0, 400), b: box(500, 400) };
    const routes = routeAll(board, [e, plain], obstacles);
    check(routes.get('e')!);
    const p = routes.get('p')!;
    if (board === 'straight') expect(p).toHaveLength(2);
    else if (board === 'curved') expect(p.length).toBeGreaterThan(2);
    else expect(axisAligned(p)).toBe(true);
  });
  it('the cache tells two shapes apart', () => {
    const e: RouteEdge = { key: 'e', from: 'a', to: 'b', a, b };
    const plain = routeAll('straight', [e], obstacles).get('e')!;
    const curvy = routeAll('straight', [{ ...e, style: 'curved' }], obstacles).get('e')!;
    expect(plain).toHaveLength(2);
    expect(curvy.length).toBeGreaterThan(2);
  });
});

describe('nudge', () => {
  const P = (...xy: number[]) => {
    const out: Point[] = [];
    for (let i = 0; i < xy.length; i += 2) out.push({ x: xy[i], y: xy[i + 1] });
    return out;
  };
  // Both run along y=50 between x=100 and x=300 before dropping to their ports.
  const a = P(0, 0, 100, 0, 100, 50, 300, 50, 300, 100, 400, 100);
  const b = P(0, 200, 120, 200, 120, 50, 280, 50, 280, 150, 400, 150);

  const cases: { name: string; routes: Record<string, Point[]>; moved: Record<string, boolean> }[] = [
    { name: 'a lone path is untouched', routes: { a }, moved: { a: false } },
    { name: 'two paths sharing a run are pulled apart', routes: { a, b }, moved: { a: true, b: true } },
    {
      name: 'runs on one line that do not overlap stay put',
      routes: { a, c: P(0, 300, 500, 300, 500, 50, 700, 50, 700, 120, 800, 120) },
      moved: { a: false, c: false },
    },
  ];
  it.each(cases)('$name', ({ routes, moved }) => {
    const out = nudge(new Map(Object.entries(routes)));
    for (const [k, ps] of out) {
      expect(axisAligned(ps), k).toBe(true);
      // Ends never move: they sit on a port.
      expect(ps[0]).toEqual(routes[k][0]);
      expect(ps[ps.length - 1]).toEqual(routes[k][routes[k].length - 1]);
      expect(JSON.stringify(ps) !== JSON.stringify(routes[k]), k).toBe(moved[k]);
    }
  });

  it('shared runs end up LANE apart, either side of the line', () => {
    const out = nudge(new Map(Object.entries({ a, b })));
    const ya = out.get('a')![2].y, yb = out.get('b')![2].y;
    expect(Math.abs(ya - yb)).toBe(LANE);
    expect((ya + yb) / 2).toBe(50);
  });

  // A* keeps a path MARGIN / 2 (8) clear of every box and no closer, so
  // that is as far as any run may move or it could enter the box.
  const crowds: { n: number; furthest: number }[] = [
    { n: 2, furthest: 2.5 },
    { n: 4, furthest: 7.5 },
    { n: 12, furthest: 8 },
    { n: 40, furthest: 8 },
  ];
  it.each(crowds)('$n shared runs move at most $furthest, all apart', ({ n, furthest }) => {
    const many: Record<string, Point[]> = {};
    for (let i = 0; i < n; i++) many[`e${i}`] = P(0, i * 10, 100, i * 10, 100, 500, 300, 500, 300, 600 + i, 400, 600 + i);
    const ys = [...nudge(new Map(Object.entries(many))).values()].map((ps) => ps[2].y);
    expect(Math.max(...ys.map((y) => Math.abs(y - 500)))).toBeCloseTo(furthest, 9);
    expect(new Set(ys).size).toBe(n);
  });

  it('does not change what it was given', () => {
    const routes = new Map(Object.entries({ a, b }));
    const before = JSON.stringify([...routes]);
    nudge(routes);
    expect(JSON.stringify([...routes])).toBe(before);
  });
});

describe('hand-drawn arrows', () => {
  const a = box(0, 0), b = box(400, 0);
  // midpointOf(a, b) is 250,30, so these corners sit 130 below it.
  const corners = [{ x: 200, y: 160 }, { x: 300, y: 160 }];
  const edge: RouteEdge = { key: 'e', from: 'a', to: 'b', a, b, route: { via: [{ x: -50, y: 130 }, { x: 50, y: 130 }] } };

  it('corners are measured from halfway between the centres', () => {
    expect(midpointOf(a, b)).toEqual({ x: 250, y: 30 });
    expect(viaOf(edge)).toEqual(corners);
    expect(viaOf({ a, b })).toEqual([]);
  });

  const onPath = (ps: Point[], p: Point) => ps.some((q, i) => {
    if (i === 0) return false;
    const r = ps[i - 1];
    const lo = (u: number, v: number) => Math.min(u, v) - 1e-6, hi = (u: number, v: number) => Math.max(u, v) + 1e-6;
    const within = p.x >= lo(r.x, q.x) && p.x <= hi(r.x, q.x) && p.y >= lo(r.y, q.y) && p.y <= hi(r.y, q.y);
    const cross = (q.x - r.x) * (p.y - r.y) - (q.y - r.y) * (p.x - r.x);
    return within && Math.abs(cross) < 1e-6 * Math.max(1, Math.hypot(q.x - r.x, q.y - r.y));
  });

  const cases: { style: EdgeStyle; check: (ps: Point[]) => void }[] = [
    { style: 'straight', check: (ps) => expect(ps.slice(1, -1)).toEqual(corners) },
    { style: 'orthogonal', check: (ps) => expect(axisAligned(ps)).toBe(true) },
    // The spline passes through every corner it was given.
    { style: 'curved', check: (ps) => { for (const c of corners) expect(ps.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1e-6)).toBe(true); } },
  ];
  it.each(cases)('$style passes through every corner, over boxes in the way', ({ style, check }) => {
    const ps = routeAll(style, [edge], [{ id: 'm', rect: box(200, 100, 100, 100) }]).get('e')!;
    check(ps);
    for (const c of corners) expect(onPath(ps, c) || style === 'curved').toBe(true);
  });

  const pinned: { name: string; style: EdgeStyle; route: RouteEdge['route']; want: { first?: Point; last?: Point } }[] = [
    { name: 'straight, from pinned', style: 'straight', route: { from: { side: 'bottom', at: 0.25 } }, want: { first: { x: 25, y: 60 } } },
    { name: 'straight, to pinned', style: 'straight', route: { to: { side: 'top', at: 1 } }, want: { last: { x: 500, y: 0 } } },
    { name: 'orthogonal, both pinned', style: 'orthogonal', route: { from: { side: 'top', at: 0.5 }, to: { side: 'top', at: 0.5 } }, want: { first: { x: 50, y: 0 }, last: { x: 450, y: 0 } } },
    { name: 'curved, to pinned', style: 'curved', route: { to: { side: 'bottom', at: 0 } }, want: { last: { x: 400, y: 60 } } },
    { name: 'orthogonal, pinned with corners', style: 'orthogonal', route: { from: { side: 'bottom', at: 0.5 }, via: [{ x: -200, y: 100 }] }, want: { first: { x: 50, y: 60 } } },
  ];
  it.each(pinned)('$name: a pinned end is where it was put', ({ style, route, want }) => {
    const ps = routeAll(style, [{ key: 'e', from: 'a', to: 'b', a, b, route }], []).get('e')!;
    if (want.first) expect(ps[0]).toEqual(want.first);
    if (want.last) expect(ps[ps.length - 1]).toEqual(want.last);
    if (style === 'orthogonal') expect(axisAligned(ps)).toBe(true);
  });

  it('a pinned end takes no room from the arrows spread along its side', () => {
    const c = box(400, 200);
    const free: RouteEdge = { key: 'f', from: 'a', to: 'c', a, b: c };
    const alone = assignPorts([free]).get('f')!;
    const ports = assignPorts([free, { ...edge, route: { from: { side: facingSides(a, c)[0], at: 0.1 } } }]).get('f')!;
    expect(ports.pa).toEqual(alone.pa);
  });

  it('a drawn path is never nudged', () => {
    const twin: RouteEdge = { ...edge, key: 'f' };
    const routes = routeAll('orthogonal', [edge, twin], []);
    // Same corners, so their middle runs share a line: free runs there would be
    // spread apart; these stay exactly where they were drawn.
    for (const k of ['e', 'f']) for (const c of corners) expect(onPath(routes.get(k)!, c), k).toBe(true);
  });

  // Pins and no corners: the path is still found round the boxes, but the
  // user drew it, so two such arrows on one line are not spread apart.
  const diagonal = box(400, 300);
  const twins: { name: string; route: RouteEdge['route']; want: Record<'e' | 'f', Point[]> }[] = [
    {
      name: 'both ends pinned',
      route: { from: { side: 'right', at: 0.5 }, to: { side: 'left', at: 0.5 } },
      want: {
        e: [{ x: 100, y: 30 }, { x: 384, y: 30 }, { x: 384, y: 330 }, { x: 400, y: 330 }],
        f: [{ x: 100, y: 30 }, { x: 384, y: 30 }, { x: 384, y: 330 }, { x: 400, y: 330 }],
      },
    },
    {
      name: 'only the start pinned',
      route: { from: { side: 'right', at: 0.5 } },
      want: {
        e: [{ x: 100, y: 30 }, { x: 384, y: 30 }, { x: 384, y: 320 }, { x: 400, y: 320 }],
        f: [{ x: 100, y: 30 }, { x: 384, y: 30 }, { x: 384, y: 340 }, { x: 400, y: 340 }],
      },
    },
    {
      name: 'only the end pinned',
      route: { to: { side: 'left', at: 0.5 } },
      want: {
        e: [{ x: 100, y: 20 }, { x: 384, y: 20 }, { x: 384, y: 330 }, { x: 400, y: 330 }],
        f: [{ x: 100, y: 40 }, { x: 384, y: 40 }, { x: 384, y: 330 }, { x: 400, y: 330 }],
      },
    },
  ];
  it.each(twins)('pinned without corners ($name): never nudged', ({ route, want }) => {
    const routes = routeAll('orthogonal', ['e', 'f'].map((key) => ({ key, from: 'a', to: 'b', a, b: diagonal, route })), []);
    expect(routes.get('e')).toEqual(want.e);
    expect(routes.get('f')).toEqual(want.f);
  });

  it('changing the route routes again', () => {
    const first = routeAll('straight', [edge], []);
    const moved = routeAll('straight', [{ ...edge, route: { via: [{ x: 0, y: 140 }] } }], []);
    expect(moved).not.toBe(first);
    expect(moved.get('e')![1]).toEqual({ x: 250, y: 170 });
  });
});

describe('throughOrthogonal', () => {
  const cases: { name: string; pa: Point; as: Side; via: Point[]; pb: Point; bs: Side; want: Point[] }[] = [
    {
      name: 'square corners are kept as they are',
      pa: { x: 0, y: 0 }, as: 'right', via: [{ x: 50, y: 0 }, { x: 50, y: 100 }], pb: { x: 100, y: 100 }, bs: 'left',
      want: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 100 }],
    },
    {
      name: 'a diagonal first step leaves along the side',
      pa: { x: 0, y: 0 }, as: 'right', via: [{ x: 50, y: 40 }], pb: { x: 100, y: 40 }, bs: 'left',
      want: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 40 }, { x: 100, y: 40 }],
    },
    {
      name: 'from the bottom, the first run goes down',
      pa: { x: 0, y: 0 }, as: 'bottom', via: [{ x: 60, y: 30 }], pb: { x: 60, y: 100 }, bs: 'top',
      want: [{ x: 0, y: 0 }, { x: 0, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 100 }],
    },
    {
      name: 'the last run enters square to its side',
      pa: { x: 0, y: 0 }, as: 'right', via: [{ x: 40, y: 0 }], pb: { x: 100, y: 80 }, bs: 'top',
      want: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }],
    },
    {
      name: 'a corner within a pixel of square is square',
      pa: { x: 0, y: 0.4 }, as: 'right', via: [{ x: 50, y: 0 }, { x: 50, y: 100 }], pb: { x: 100, y: 100 }, bs: 'left',
      want: [{ x: 0, y: 0.4 }, { x: 50, y: 0.4 }, { x: 50, y: 100 }, { x: 100, y: 100 }],
    },
  ];
  it.each(cases)('$name', ({ pa, as, via, pb, bs, want }) => {
    const ps = throughOrthogonal(pa, as, via, pb, bs);
    expect(ps).toEqual(want);
    expect(axisAligned(ps)).toBe(true);
  });
});

describe('portAt', () => {
  const r = box(0, 0, 100, 50);
  const cases: { name: string; p: Point; want: { side: Side; at: number } }[] = [
    { name: 'on the left', p: { x: 0, y: 25 }, want: { side: 'left', at: 0.5 } },
    { name: 'just outside the right', p: { x: 104, y: 10 }, want: { side: 'right', at: 0.2 } },
    { name: 'inside, nearest the top', p: { x: 30, y: 5 }, want: { side: 'top', at: 0.3 } },
    { name: 'below', p: { x: 90, y: 90 }, want: { side: 'bottom', at: 0.9 } },
    { name: 'off to the right, nearer the top line', p: { x: 130, y: 20 }, want: { side: 'right', at: 0.4 } },
    { name: 'well above', p: { x: 30, y: -40 }, want: { side: 'top', at: 0.3 } },
  ];
  it.each(cases)('$name', ({ p, want }) => expect(portAt(r, p)).toEqual(want));
  it.each(['left', 'right', 'top', 'bottom'] as Side[])('%s round-trips through portOn', (side) => {
    expect(portAt(r, portOn(r, side, 0.3))).toEqual({ side, at: 0.3 });
  });
});
