import { describe, expect, it } from 'vitest';
import { busRoutes } from './bus';
import type { Rect } from './geometry';
import type { Obstacle, RouteEdge } from './route';

const r = (x: number, y: number, w = 200, h = 96): Rect => ({ x, y, w, h });
const into = (to: string, t: Rect, sources: Record<string, Rect>): RouteEdge[] =>
  Object.entries(sources).map(([from, a]) => ({ key: `${from}>${to}`, from, to, a, b: t }));
const boxes = (edges: RouteEdge[], extra: Obstacle[] = []): Obstacle[] => {
  const all = new Map<string, Rect>();
  for (const e of edges) all.set(e.from, e.a).set(e.to, e.b);
  return [...[...all].map(([id, rect]) => ({ id, rect })), ...extra];
};

describe('busRoutes', () => {
  const t = r(400, 100);
  const cases: { name: string; edges: RouteEdge[]; extra?: Obstacle[]; want: Record<string, { x: number; y: number }[]> }[] = [
    {
      name: 'from the left: one trunk half way across the gap, staggered ports in source order',
      edges: into('t', t, { s1: r(0, 0), s2: r(0, 120), s3: r(0, 240) }),
      want: {
        's1>t': [{ x: 200, y: 48 }, { x: 300, y: 48 }, { x: 300, y: 124 }, { x: 400, y: 124 }],
        // Its port is level with it: one straight run, through the trunk.
        's2>t': [{ x: 200, y: 148 }, { x: 400, y: 148 }],
        's3>t': [{ x: 200, y: 288 }, { x: 300, y: 288 }, { x: 300, y: 172 }, { x: 400, y: 172 }],
      },
    },
    {
      name: 'from the right: the same, mirrored',
      edges: into('t', r(0, 100), { s1: r(400, 0), s3: r(400, 240) }),
      want: {
        's1>t': [{ x: 400, y: 48 }, { x: 300, y: 48 }, { x: 300, y: 132 }, { x: 200, y: 132 }],
        's3>t': [{ x: 400, y: 288 }, { x: 300, y: 288 }, { x: 300, y: 164 }, { x: 200, y: 164 }],
      },
    },
    {
      name: 'from above: the trunk runs across, the ports along the top',
      edges: into('t', r(300, 400), { s1: r(0, 0), s2: r(600, 0) }),
      want: {
        's1>t': [{ x: 100, y: 96 }, { x: 100, y: 248 }, { x: 366.667, y: 248 }, { x: 366.667, y: 400 }],
        's2>t': [{ x: 700, y: 96 }, { x: 700, y: 248 }, { x: 433.333, y: 248 }, { x: 433.333, y: 400 }],
      },
    },
    {
      name: 'from below',
      edges: into('t', r(0, 0), { s1: r(0, 400) }),
      want: { 's1>t': [{ x: 100, y: 400 }, { x: 100, y: 96 }] },
    },
    {
      name: 'a source on another side keeps its own route',
      edges: into('t', t, { s1: r(0, 0), s2: r(0, 240), odd: r(800, 100) }),
      want: {
        's1>t': [{ x: 200, y: 48 }, { x: 300, y: 48 }, { x: 300, y: 132 }, { x: 400, y: 132 }],
        's2>t': [{ x: 200, y: 288 }, { x: 300, y: 288 }, { x: 300, y: 164 }, { x: 400, y: 164 }],
      },
    },
    {
      name: 'a source too close to make room for a trunk keeps its own route',
      edges: into('t', t, { near: r(190, 0) }),
      want: {},
    },
    {
      name: 'a bus that would cross a box keeps its own route',
      edges: into('t', t, { s1: r(0, 0), s3: r(0, 240) }),
      extra: [{ id: 'wall', rect: r(280, 260, 40, 40) }],
      want: { 's1>t': [{ x: 200, y: 48 }, { x: 300, y: 48 }, { x: 300, y: 132 }, { x: 400, y: 132 }] },
    },
  ];
  it.each(cases)('$name', ({ edges, extra, want }) => {
    const got = busRoutes(edges, boxes(edges, extra));
    const round = (ps: { x: number; y: number }[]) => ps.map((p) => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 }));
    expect(Object.fromEntries([...got].map(([k, ps]) => [k, round(ps)]))).toEqual(want);
  });

  it('every bus run is horizontal or vertical', () => {
    const edges = into('t', t, { s1: r(0, 0), s2: r(0, 120), s3: r(0, 240) });
    for (const ps of busRoutes(edges, boxes(edges)).values()) {
      for (let i = 1; i < ps.length; i++) expect(ps[i].x === ps[i - 1].x || ps[i].y === ps[i - 1].y).toBe(true);
    }
  });
});
