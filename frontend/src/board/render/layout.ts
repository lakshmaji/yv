// Positions for the boxes on one level. An element with a stored x/y keeps
// it; one without (fresh from an import) is placed on a grid after the
// placed ones, so a hand-written file still opens tidily.
import type { BoardElement } from '../../types';
import { DEFAULT_SIZE } from '../catalog/registry';
import type { Rect } from './geometry';
import { union } from './geometry';

export const GRID = { cellW: 260, cellH: 170 };

export function rectOf(e: BoardElement, x: number, y: number): Rect {
  return { x, y, w: e.w || DEFAULT_SIZE.w, h: e.h || DEFAULT_SIZE.h };
}

export function layoutLevel(elements: readonly BoardElement[]): Map<string, Rect> {
  const out = new Map<string, Rect>();
  const unplaced: BoardElement[] = [];
  for (const e of elements) {
    if (e.x === undefined || e.y === undefined) unplaced.push(e);
    else out.set(e.id, rectOf(e, e.x, e.y));
  }
  if (!unplaced.length) return out;
  const placed = union([...out.values()]);
  const top = out.size ? placed.y + placed.h + 60 : 0;
  const left = out.size ? placed.x : 0;
  const cols = Math.max(1, Math.ceil(Math.sqrt(unplaced.length)));
  unplaced.forEach((e, i) => {
    out.set(e.id, rectOf(e, left + (i % cols) * GRID.cellW, top + Math.floor(i / cols) * GRID.cellH));
  });
  return out;
}

/**
 * External neighbours go in a column outside the level's bounds: callers on
 * the left, callees on the right, so arrows read left to right.
 */
export function layoutExternals(
  bounds: Rect,
  externals: readonly { el: BoardElement; side: 'left' | 'right' }[],
): Map<string, Rect> {
  const out = new Map<string, Rect>();
  const gap = 120;
  const sides = { left: 0, right: 0 };
  for (const { el, side } of externals) {
    const r = rectOf(el, 0, 0);
    const i = sides[side]++;
    r.x = side === 'left' ? bounds.x - gap - r.w : bounds.x + bounds.w + gap;
    r.y = bounds.y + i * (r.h + 40);
    out.set(el.id, r);
  }
  return out;
}
