import { describe, expect, it } from 'vitest';
import type { BoardElement, BoardRelation } from '../../types';
import { buildHierarchy, type FocusId } from '../model/hierarchy';
import { birdsEyeGraph, birdsEyePositions, levelGraphs, levelPositions } from './elkGraph';

//   web (0,0)   shop (300,0)   idp (600,0)
//               ├─ api (40,30) ─ ctrl (0,0), repo (0,150)
//               └─ db (340,30)
const at = (id: string, x: number, y: number, parentId?: string): BoardElement =>
  ({ id, parentId, level: parentId ? 'container' : 'context', name: id, x, y });
const elements = [
  at('web', 0, 0), at('shop', 300, 0), at('idp', 600, 0),
  at('api', 40, 30, 'shop'), at('db', 340, 30, 'shop'),
  at('ctrl', 0, 0, 'api'), at('repo', 0, 150, 'api'),
];
const relations: BoardRelation[] = [
  { id: 'r1', from: 'web', to: 'ctrl' },
  { id: 'r2', from: 'ctrl', to: 'repo' },
  { id: 'r3', from: 'repo', to: 'db' },
  { id: 'self', from: 'db', to: 'db' },
];
const h = buildHierarchy(elements);

describe('levelGraphs', () => {
  const cases: { name: string; focus: FocusId; open: string[]; want: { parent: FocusId; origin: { x: number; y: number }; nodes: string[]; edges: string[] }[] }[] = [
    {
      name: 'the open level alone, its arrows rolled up',
      focus: null, open: [],
      want: [{ parent: null, origin: { x: 0, y: 0 }, nodes: ['web', 'shop', 'idp'], edges: ['web>shop'] }],
    },
    {
      name: 'and the level inside each box expanded in place, each flat',
      focus: null, open: ['shop', 'api'],
      want: [
        { parent: null, origin: { x: 0, y: 0 }, nodes: ['web', 'shop', 'idp'], edges: ['web>shop'] },
        { parent: 'shop', origin: { x: 40, y: 30 }, nodes: ['api', 'db'], edges: ['api>db'] },
        { parent: 'api', origin: { x: 0, y: 0 }, nodes: ['ctrl', 'repo'], edges: ['ctrl>repo'] },
      ],
    },
    {
      name: 'an open box not on screen adds nothing',
      focus: null, open: ['api'],
      want: [{ parent: null, origin: { x: 0, y: 0 }, nodes: ['web', 'shop', 'idp'], edges: ['web>shop'] }],
    },
    { name: 'a leaf has nothing to arrange', focus: 'ctrl', open: [], want: [] },
  ];
  it.each(cases)('$name', ({ focus, open, want }) => {
    const got = levelGraphs(h, { relations }, focus, new Set(open)).map((l) => ({
      parent: l.parent,
      origin: l.origin,
      nodes: (l.graph.children ?? []).map((n) => n.id),
      edges: (l.graph.edges ?? []).map((e) => `${e.sources[0]}>${e.targets[0]}`),
    }));
    expect(got).toEqual(want);
  });

  const directions: { layout?: 'grid' | 'layered-lr' | 'layered-tb'; want: string }[] = [
    { want: 'RIGHT' }, { layout: 'layered-lr', want: 'RIGHT' }, { layout: 'layered-tb', want: 'DOWN' },
  ];
  it.each(directions)('direction for layout $layout is $want', ({ layout, want }) => {
    expect(levelGraphs(h, { relations, layout }, null, new Set())[0].graph.layoutOptions?.['elk.direction']).toBe(want);
  });
});

describe('levelPositions', () => {
  const cases: { name: string; kids: { id: string; x: number; y: number }[]; origin: { x: number; y: number }; want: Record<string, { x: number; y: number }> }[] = [
    { name: 'moved to start at the origin', kids: [{ id: 'a', x: 12, y: 12 }, { id: 'b', x: 332.4, y: 52.6 }], origin: { x: 100, y: 50 }, want: { a: { x: 100, y: 50 }, b: { x: 420, y: 91 } } },
    { name: 'nothing laid out', kids: [], origin: { x: 0, y: 0 }, want: {} },
  ];
  it.each(cases)('$name', ({ kids, origin, want }) => {
    expect(Object.fromEntries(levelPositions({ id: 'g', children: kids }, origin))).toEqual(want);
  });
});

describe('birdsEyeGraph', () => {
  const g = birdsEyeGraph(h, { relations });
  it('nests every element under its parent', () => {
    const tree = (n: typeof g): unknown => (n.children?.length ? { [n.id]: n.children.map(tree) } : n.id);
    expect(tree(g)).toEqual({ board: ['web', { shop: [{ api: ['ctrl', 'repo'] }, 'db'] }, 'idp'] });
  });
  it('draws every relation between its real ends, and no loop', () => {
    expect((g.edges ?? []).map((e) => `${e.sources[0]}>${e.targets[0]}`)).toEqual(['web>ctrl', 'ctrl>repo', 'repo>db']);
    expect(g.layoutOptions?.['elk.hierarchyHandling']).toBe('INCLUDE_CHILDREN');
  });
  it('pads a group as a frame is padded', () => {
    expect(g.children?.[1].layoutOptions?.['elk.padding']).toBe('[top=54,left=20,bottom=20,right=20]');
  });
});

describe('birdsEyePositions', () => {
  it('measures children from their frame’s content, never negative', () => {
    const laid = {
      id: 'board',
      children: [
        { id: 'web', x: 0, y: 10 },
        { id: 'shop', x: 320.4, y: 0, children: [{ id: 'api', x: 20, y: 54, children: [{ id: 'ctrl', x: 60.6, y: 100 }] }, { id: 'db', x: 10, y: 50 }] },
      ],
    };
    expect(Object.fromEntries(birdsEyePositions(laid))).toEqual({
      web: { x: 0, y: 10 }, shop: { x: 320, y: 0 }, api: { x: 0, y: 0 }, ctrl: { x: 41, y: 46 }, db: { x: 0, y: 0 },
    });
  });
});
