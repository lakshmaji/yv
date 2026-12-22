import { describe, expect, it } from 'vitest';
import type { BoardElement, BoardLayout, BoardRelation } from '../../types';
import { buildHierarchy } from '../model/hierarchy';
import { anchorBirdsEye, contentPoint } from './anchor';
import { layoutNested } from './nested';

// A caller `a` and two boxes it calls: `big`, very wide, and the frame `g`,
// which holds `outer` holding the leaf `c`. In a layered level `g` is centred
// across `big`'s width, so growing it moves it.
const el = (id: string, extra: Partial<BoardElement> = {}): BoardElement => ({ id, level: 'container', name: id, w: 200, h: 96, ...extra });
const elements: BoardElement[] = [
  el('a'),
  el('big', { w: 2000 }),
  el('g'),
  el('outer', { parentId: 'g', level: 'component' }),
  el('c', { parentId: 'outer', level: 'code' }),
];
const relations: BoardRelation[] = [{ id: 'r1', from: 'a', to: 'big' }, { id: 'r2', from: 'a', to: 'c' }];

const rectOf = (layout: BoardLayout, els: readonly BoardElement[], id: string) =>
  layoutNested(buildHierarchy(els), { layout, relations }).find((b) => b.id === id)!.rect;
const withOffset = (id: string, at: { x: number; y: number }) => elements.map((e) => (e.id === id ? { ...e, birdsEye: at } : e));

describe('anchorBirdsEye', () => {
  const cases: { name: string; layout: BoardLayout; id: string; by: { x: number; y: number }; want?: { x: number; y: number } }[] = [
    { name: 'a grid level does not move the frame: the naive offset is right', layout: 'grid', id: 'c', by: { x: 300, y: 40 }, want: { x: 300, y: 40 } },
    { name: 'a layered frame that re-centres as it grows', layout: 'layered-lr', id: 'outer', by: { x: 300, y: 40 } },
    { name: 'two re-centring frames deep', layout: 'layered-lr', id: 'c', by: { x: 300, y: 120 } },
    { name: 'top to bottom', layout: 'layered-tb', id: 'c', by: { x: 120, y: 300 } },
  ];
  it.each(cases)('$name: the box lands on the target', ({ layout, id, by, want }) => {
    const start = rectOf(layout, elements, id);
    const target = { x: start.x + by.x, y: start.y + by.y };
    const at = anchorBirdsEye({ layout, relations }, elements, id, target, by);
    const drawn = rectOf(layout, withOffset(id, at), id);
    expect(drawn.x).toBeCloseTo(target.x, 0);
    expect(drawn.y).toBeCloseTo(target.y, 0);
    if (want) expect(at).toEqual(want);
  });

  it('the naive offset misses in a layered level (the bug this settles)', () => {
    const start = rectOf('layered-lr', elements, 'c');
    const drawn = rectOf('layered-lr', withOffset('c', { x: 300, y: 120 }), 'c');
    expect(Math.abs(drawn.x - (start.x + 300)) + Math.abs(drawn.y - (start.y + 120))).toBeGreaterThan(20);
  });

  it('never stores a position above or left of the content', () => {
    const start = rectOf('grid', elements, 'c');
    expect(anchorBirdsEye({ layout: 'grid', relations }, elements, 'c', { x: start.x - 500, y: start.y - 500 }, { x: -500, y: -500 })).toEqual({ x: 0, y: 0 });
  });
});

describe('contentPoint', () => {
  const board = { layout: 'layered-lr' as const, relations, elements };
  const cases: { name: string; parentId: string | null; at: { x: number; y: number }; want: () => { x: number; y: number } }[] = [
    { name: 'on the board, an offset is the world point', parentId: null, at: { x: 30, y: 70 }, want: () => ({ x: 30, y: 70 }) },
    { name: 'a frame of no such id is the board', parentId: 'nope', at: { x: 30, y: 70 }, want: () => ({ x: 30, y: 70 }) },
    {
      name: "a frame's content origin is where its first child is drawn",
      parentId: 'g',
      at: { x: 0, y: 0 },
      want: () => {
        const r = rectOf('layered-lr', elements, 'outer');
        return { x: r.x, y: r.y };
      },
    },
  ];
  it.each(cases)('$name', ({ parentId, at, want }) => {
    expect(contentPoint(board, parentId, at)).toEqual(want());
  });
});
