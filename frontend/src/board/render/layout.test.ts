import { describe, expect, it } from 'vitest';
import { GRID, layoutExternals, layoutLevel } from './layout';
import type { BoardElement } from '../../types';

const el = (id: string, x?: number, y?: number, w?: number): BoardElement => ({ id, level: 'context', name: id, x, y, w });

describe('layoutLevel', () => {
  it('keeps stored positions', () => {
    const m = layoutLevel([el('a', 10, 20, 150)]);
    expect(m.get('a')).toEqual({ x: 10, y: 20, w: 150, h: 96 });
  });

  const grids = [
    { n: 1, cols: 1 },
    { n: 4, cols: 2 },
    { n: 5, cols: 3 },
    { n: 10, cols: 4 },
  ];
  it.each(grids)('places $n unplaced elements on a $cols-column grid', ({ n, cols }) => {
    const m = layoutLevel(Array.from({ length: n }, (_, i) => el(`e${i}`)));
    const xs = new Set([...m.values()].map((r) => r.x));
    expect(xs.size).toBe(Math.min(n, cols));
    expect(m.get('e1')?.x ?? GRID.cellW).toBe(GRID.cellW);
  });

  it('puts unplaced elements below placed ones', () => {
    const m = layoutLevel([el('a', 0, 0), el('b')]);
    expect(m.get('b')!.y).toBeGreaterThan(m.get('a')!.y + m.get('a')!.h);
  });

  it('never overlaps grid cells', () => {
    const rects = [...layoutLevel(Array.from({ length: 9 }, (_, i) => el(`e${i}`))).values()];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const [a, b] = [rects[i], rects[j]];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      expect(overlap).toBe(false);
    }
  });
});

describe('layoutExternals', () => {
  const bounds = { x: 0, y: 0, w: 500, h: 300 };
  const cases: { side: 'left' | 'right'; check: (x: number) => boolean }[] = [
    { side: 'left', check: (x) => x < bounds.x },
    { side: 'right', check: (x) => x > bounds.x + bounds.w },
  ];
  it.each(cases)('$side neighbours sit outside the bounds', ({ side, check }) => {
    const m = layoutExternals(bounds, [{ el: el('a'), side }, { el: el('b'), side }]);
    expect(check(m.get('a')!.x)).toBe(true);
    expect(m.get('b')!.y).toBeGreaterThan(m.get('a')!.y);
  });
});
