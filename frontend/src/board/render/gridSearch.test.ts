import { describe, expect, it } from 'vitest';
import type { Point, Rect } from './geometry';
import { DIRS, MAX_CELLS, search } from './gridSearch';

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
