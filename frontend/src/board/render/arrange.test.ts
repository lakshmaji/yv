import { describe, expect, it } from 'vitest';
import {
  backEdges, crossings, disjoint, layered, layers, orderLayers, LAYER_GAP, ROW_GAP,
  type ArrangeEdge, type ArrangeNode, type Direction,
} from './arrange';

const E = (s: string): ArrangeEdge[] =>
  s.split(/\s+/).filter(Boolean).map((p) => {
    const [from, to] = p.split('>');
    return { from, to };
  });
const N = (ids: string, w = 100, h = 60): ArrangeNode[] => ids.split('').map((id) => ({ id, w, h }));

describe('backEdges', () => {
  const cases: { name: string; ids: string; edges: string; want: number[] }[] = [
    { name: 'a chain has none', ids: 'abc', edges: 'a>b b>c', want: [] },
    { name: 'a two-cycle loses its return', ids: 'ab', edges: 'a>b b>a', want: [1] },
    { name: 'a triangle loses its closing edge', ids: 'abc', edges: 'a>b b>c c>a', want: [2] },
    { name: 'a self-loop is a back edge', ids: 'a', edges: 'a>a', want: [0] },
    { name: 'a diamond has none', ids: 'abcd', edges: 'a>b a>c b>d c>d', want: [] },
  ];
  it.each(cases)('$name', ({ ids, edges, want }) => expect([...backEdges(ids.split(''), E(edges))].sort()).toEqual(want));
});

describe('layers', () => {
  const cases: { name: string; ids: string; edges: string; want: Record<string, number> }[] = [
    { name: 'no edges: all first', ids: 'abc', edges: '', want: { a: 0, b: 0, c: 0 } },
    { name: 'a chain', ids: 'abc', edges: 'a>b b>c', want: { a: 0, b: 1, c: 2 } },
    { name: 'chain given backwards still layers by calls', ids: 'cba', edges: 'a>b b>c', want: { a: 0, b: 1, c: 2 } },
    { name: 'longest path wins', ids: 'abcd', edges: 'a>b b>c a>c c>d', want: { a: 0, b: 1, c: 2, d: 3 } },
    { name: 'a cycle still layers', ids: 'abc', edges: 'a>b b>c c>a', want: { a: 0, b: 1, c: 2 } },
    { name: 'request and reply', ids: 'ab', edges: 'a>b b>a', want: { a: 0, b: 1 } },
    { name: 'edges to unknown boxes are ignored', ids: 'ab', edges: 'a>b b>z', want: { a: 0, b: 1 } },
  ];
  it.each(cases)('$name', ({ ids, edges, want }) => expect(Object.fromEntries(layers(ids.split(''), E(edges)))).toEqual(want));
});

describe('orderLayers', () => {
  it('untangles a crossing', () => {
    // a→d and b→c cross when the second layer keeps input order c, d.
    const ids = 'abcd'.split('');
    const edges = E('a>d b>c');
    const l = layers(ids, edges);
    const naive = [['a', 'b'], ['c', 'd']];
    expect(crossings(naive, edges)).toBe(1);
    const rows = orderLayers(ids, edges, l);
    expect(crossings(rows, edges)).toBe(0);
  });

  it('keeps input order where nothing pulls', () => {
    const ids = 'abcde'.split('');
    expect(orderLayers(ids, [], layers(ids, []))).toEqual([ids]);
  });

  it('is deterministic', () => {
    const ids = 'abcdefgh'.split('');
    const edges = E('a>e a>f b>g c>h d>e b>f c>e');
    const l = layers(ids, edges);
    expect(orderLayers(ids, edges, l)).toEqual(orderLayers(ids, edges, l));
  });
});

describe('orderLayers pinned orders', () => {
  // Literal orders, so indexing the neighbours cannot quietly change which
  // way a tie falls (or which box a self-loop or reply arrow pulls).
  const cases: { name: string; ids: string; edges: string; want: string[][] }[] = [
    { name: 'shared callees', ids: 'abcdefgh', edges: 'a>e a>f b>g c>h d>e b>f c>e', want: [['b', 'a', 'd', 'c'], ['g', 'f', 'e', 'h']] },
    { name: 'a self-loop and a reply', ids: 'abcdef', edges: 'a>f b>e c>d a>a d>a', want: [['b', 'c'], ['e', 'd'], ['a'], ['f']] },
    { name: 'an edge skipping a layer', ids: 'abcdefg', edges: 'a>d b>d c>e a>f c>g e>g', want: [['a', 'c', 'b'], ['f', 'e', 'd'], ['g']] },
  ];
  it.each(cases)('$name', ({ ids, edges, want }) => {
    const l = layers(ids.split(''), E(edges));
    expect(orderLayers(ids.split(''), E(edges), l)).toEqual(want);
  });
});

describe('crossings', () => {
  const cases: { name: string; rows: string[][]; edges: string; want: number }[] = [
    { name: 'parallel', rows: [['a', 'b'], ['c', 'd']], edges: 'a>c b>d', want: 0 },
    { name: 'crossed', rows: [['a', 'b'], ['c', 'd']], edges: 'a>d b>c', want: 1 },
    { name: 'shared end is not a crossing', rows: [['a', 'b'], ['c']], edges: 'a>c b>c', want: 0 },
    { name: 'edge skipping a layer is not counted', rows: [['a'], ['b'], ['c']], edges: 'a>c', want: 0 },
  ];
  it.each(cases)('$name', ({ rows, edges, want }) => expect(crossings(rows, E(edges))).toBe(want));
});

describe('layered', () => {
  const dirs: Direction[] = ['lr', 'tb'];

  it.each(dirs)('%s: a chain runs along the direction', (dir) => {
    const at = layered(N('abc'), E('a>b b>c'), dir);
    const key = dir === 'lr' ? 'x' : 'y';
    const other = dir === 'lr' ? 'y' : 'x';
    expect(at.get('a')![key]).toBe(0);
    expect(at.get('b')![key]).toBe((dir === 'lr' ? 100 : 60) + LAYER_GAP);
    expect(at.get('c')![key]).toBeGreaterThan(at.get('b')![key]);
    // One box per layer: all on one line across.
    expect(new Set([...at.values()].map((p) => p[other])).size).toBe(1);
  });

  it.each(dirs)('%s: a fan-out stacks the consumers across one layer', (dir) => {
    const at = layered(N('hxyz'), E('h>x h>y h>z'), dir);
    const key = dir === 'lr' ? 'x' : 'y';
    expect(new Set(['x', 'y', 'z'].map((id) => at.get(id)![key])).size).toBe(1);
    // The producer is centred against the three.
    const other = dir === 'lr' ? 'y' : 'x';
    const size = dir === 'lr' ? 60 : 100;
    const mid = (at.get('x')![other] + at.get('z')![other] + size) / 2;
    expect(at.get('h')![other] + size / 2).toBe(mid);
  });

  const shapes: { name: string; nodes: ArrangeNode[]; edges: string }[] = [
    { name: 'empty', nodes: [], edges: '' },
    { name: 'no edges', nodes: N('abcdef'), edges: '' },
    { name: 'mixed sizes', nodes: [{ id: 'a', w: 300, h: 200 }, { id: 'b', w: 80, h: 40 }, { id: 'c', w: 160, h: 400 }], edges: 'a>b a>c' },
    { name: 'cyclic', nodes: N('abcd'), edges: 'a>b b>c c>a c>d d>a' },
    { name: 'wide', nodes: N('abcdefghij'), edges: 'a>b a>c a>d a>e b>f c>g d>h e>i f>j' },
  ];
  describe.each(dirs)('%s', (dir) => {
    it.each(shapes)('$name: every box placed, none overlap, starts at 0', ({ nodes, edges }) => {
      const at = layered(nodes, E(edges), dir);
      expect(at.size).toBe(nodes.length);
      const rects = nodes.map((n) => ({ ...at.get(n.id)!, w: n.w, h: n.h }));
      expect(disjoint(rects)).toBe(true);
      if (nodes.length) {
        expect(Math.min(...rects.map((r) => r.x))).toBe(0);
        expect(Math.min(...rects.map((r) => r.y))).toBe(0);
      }
    });
  });

  it('gaps between boxes in one layer are ROW_GAP', () => {
    const at = layered(N('ab'), [], 'lr');
    expect(at.get('b')!.y - at.get('a')!.y).toBe(60 + ROW_GAP);
  });
});

describe('disjoint', () => {
  const cases: { name: string; rects: { x: number; y: number; w: number; h: number }[]; want: boolean }[] = [
    { name: 'none', rects: [], want: true },
    { name: 'apart', rects: [{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 }], want: true },
    { name: 'touching', rects: [{ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }], want: true },
    { name: 'overlapping', rects: [{ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }], want: false },
  ];
  it.each(cases)('$name', ({ rects, want }) => expect(disjoint(rects)).toBe(want));
});
