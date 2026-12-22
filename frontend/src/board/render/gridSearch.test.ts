import { describe, expect, it } from 'vitest';
import type { Point, Rect } from './geometry';
import { blockedGrid, DIRS, MAX_CELLS, search } from './gridSearch';

const box = (x: number, y: number, w = 100, h = 60): Rect => ({ x, y, w, h });
const right = DIRS.findIndex((d) => d.x === 1);
const left = DIRS.findIndex((d) => d.x === -1);

/** n boxes down a diagonal, each on its own grid lines: about (2n)² points. */
const stair = (n: number) => Array.from({ length: n }, (_, i) => box(200 + 101 * i, 200 + 61 * i));

describe('search', () => {
  const window = box(-100, -100, 1200, 800);
  const cases: { name: string; blocks: Rect[]; window: Rect; want: Point[] | null }[] = [
    {
      name: 'nothing between: one straight run',
      blocks: [], window,
      want: [{ x: 0, y: 100 }, { x: 600, y: 100 }],
    },
    {
      name: 'a box between: round it',
      blocks: [box(250, 50, 100, 100)], window,
      // A tie on cost (four bends either way); the search keeps the first it finds.
      want: [{ x: 0, y: 100 }, { x: 234, y: 100 }, { x: 234, y: 166 }, { x: 366, y: 166 }, { x: 600, y: 166 }, { x: 600, y: 100 }],
    },
    {
      name: 'walled off: no way',
      blocks: [box(250, -100, 100, 800)], window,
      want: null,
    },
    {
      // 300 boxes on their own lines are ~370,000 points: past the cap, so
      // nothing is allocated and the caller falls back.
      name: 'a grid past MAX_CELLS: no search',
      blocks: stair(300), window: box(-100, -100, 31000, 19000),
      want: null,
    },
  ];
  it.each(cases)('$name', ({ blocks, window, want }) => {
    expect(search({ x: 0, y: 100 }, right, { x: 600, y: 100 }, left, blocks, window)).toEqual(want);
  });

  it('the cap is 2^18 points', () => expect(MAX_CELLS).toBe(262144));
});

describe('blockedGrid', () => {
  // Lines at x = 0, 10, 20, 30 and y = 0, 10, 20.
  const xs = [0, 10, 20, 30], ys = [0, 10, 20];
  /** The [i, j] of every flag that is set. */
  const set = (m: Int32Array) => [...m.slice(0, xs.length * ys.length)].flatMap((v, k) => (v ? [[k % xs.length, Math.floor(k / xs.length)]] : []));
  const cases: { name: string; boxes: Rect[]; point: number[][]; across: number[][]; down: number[][] }[] = [
    { name: 'no boxes: nothing blocked', boxes: [], point: [], across: [], down: [] },
    {
      name: 'a box over two points',
      boxes: [box(5, 5, 20, 10)],
      point: [[1, 1], [2, 1]],
      across: [[0, 1], [1, 1], [2, 1]],
      down: [[1, 0], [2, 0], [1, 1], [2, 1]],
    },
    { name: 'a box on the lines only touches them', boxes: [box(10, 0, 10, 10)], point: [], across: [], down: [] },
    {
      name: 'overlapping boxes block their union once',
      boxes: [box(5, 5, 10, 10), box(5, 5, 20, 10)],
      point: [[1, 1], [2, 1]],
      across: [[0, 1], [1, 1], [2, 1]],
      down: [[1, 0], [2, 0], [1, 1], [2, 1]],
    },
    {
      name: 'a box past the grid blocks up to its edge',
      boxes: [box(-50, -50, 65, 200)],
      point: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
      across: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
      down: [[0, 0], [1, 0], [0, 1], [1, 1]],
    },
  ];
  it.each(cases)('$name', ({ boxes, point, across, down }) => {
    const b = blockedGrid(xs, ys, boxes);
    expect(set(b.point)).toEqual(point);
    expect(set(b.across)).toEqual(across);
    expect(set(b.down)).toEqual(down);
  });
});
