import { beforeEach, describe, expect, it } from 'vitest';
import type { EdgeStyle } from '../../types';
import type { Point, Rect } from './geometry';
import {
  assignPorts, clearRouteCache, curved, facingSides, orthogonal, pathLength, pointAlong, portOn,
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
