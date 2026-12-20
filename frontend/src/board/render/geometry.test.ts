import { describe, expect, it } from 'vitest';
import { center, contains, exitPoint, lerpPoint, union, type Point, type Rect } from './geometry';

const r: Rect = { x: 0, y: 0, w: 100, h: 50 };

describe('exitPoint', () => {
  const cases: { name: string; toward: Point; want: Point }[] = [
    { name: 'right', toward: { x: 500, y: 25 }, want: { x: 100, y: 25 } },
    { name: 'left', toward: { x: -500, y: 25 }, want: { x: 0, y: 25 } },
    { name: 'below', toward: { x: 50, y: 500 }, want: { x: 50, y: 50 } },
    { name: 'above', toward: { x: 50, y: -500 }, want: { x: 50, y: 0 } },
    { name: 'steep diagonal leaves through the bottom', toward: { x: 100, y: 125 }, want: { x: 62.5, y: 50 } },
    { name: 'exact diagonal leaves at the corner', toward: { x: 150, y: 75 }, want: { x: 100, y: 50 } },
    { name: 'centre itself', toward: { x: 50, y: 25 }, want: { x: 50, y: 25 } },
  ];
  it.each(cases)('$name', ({ toward, want }) => expect(exitPoint(r, toward)).toEqual(want));
});

describe('helpers', () => {
  it('center', () => expect(center(r)).toEqual({ x: 50, y: 25 }));
  it('lerpPoint', () => expect(lerpPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.5)).toEqual({ x: 5, y: 10 }));
  const unions: { rects: Rect[]; want: Rect }[] = [
    { rects: [], want: { x: 0, y: 0, w: 0, h: 0 } },
    { rects: [r], want: r },
    { rects: [r, { x: 200, y: -10, w: 10, h: 10 }], want: { x: 0, y: -10, w: 210, h: 60 } },
  ];
  it.each(unions)('union of $rects.length', ({ rects, want }) => expect(union(rects)).toEqual(want));
  const points: { p: Point; want: boolean }[] = [
    { p: { x: 50, y: 25 }, want: true },
    { p: { x: 100, y: 50 }, want: true },
    { p: { x: 101, y: 25 }, want: false },
  ];
  it.each(points)('contains $p', ({ p, want }) => expect(contains(r, p)).toBe(want));
});
