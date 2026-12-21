// The bird's-eye layout: every element at once, each group drawn as a frame
// around its children, down to the leaves.
//
// Positions on a board are stored per level (a child's x/y is relative to its
// own level, not to its parent's box), and a group's frame has to grow to
// hold its children, so the stored positions cannot simply be reused: two
// neighbours that sat side by side would overlap once they became frames.
// Instead each level keeps its *reading order* — rows by stored y, then x —
// and is packed into rows that cannot overlap. Nothing here writes back:
// the levels view keeps exactly the positions the user chose.
import type { BoardElement } from '../../types';
import { childrenOf, type FocusId, type Hierarchy } from '../model/hierarchy';
import type { Rect } from './geometry';
import { layoutLevel, rectOf } from './layout';

/** Space inside a frame, and the strip at its top that carries its name. */
export const FRAME = { pad: 20, head: 34, gap: 40 };

export interface NestedBox {
  id: string;
  rect: Rect;
  /** 0 for the board's top level. */
  depth: number;
  /** Has children, so drawn as a frame around them. */
  group: boolean;
}

interface Sized {
  id: string;
  w: number;
  h: number;
  /** Children's offsets inside this box's content area. */
  kids: { box: Sized; x: number; y: number }[];
}

/**
 * Orders a level the way it reads — top to bottom, left to right, by stored
 * position — then packs it into rows. A new row starts when an element sits
 * clearly below the first element of the current row (more than half its
 * height), so boxes the user lined up stay on one line.
 */
export function packRows(
  order: readonly { id: string; x: number; y: number; h: number }[],
  size: ReadonlyMap<string, { w: number; h: number }>,
  gap = FRAME.gap,
): Map<string, { x: number; y: number }> {
  const sorted = [...order].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: (typeof sorted)[] = [];
  for (const it of sorted) {
    const row = rows[rows.length - 1];
    if (row && it.y - row[0].y < row[0].h / 2) row.push(it);
    else rows.push([it]);
  }
  const out = new Map<string, { x: number; y: number }>();
  let y = 0;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let x = 0;
    let tallest = 0;
    for (const it of row) {
      const s = size.get(it.id)!;
      out.set(it.id, { x, y });
      x += s.w + gap;
      tallest = Math.max(tallest, s.h);
    }
    y += tallest + gap;
  }
  return out;
}

function sizeLevel(h: Hierarchy, parent: FocusId, guard: Set<string>): { boxes: Sized[]; at: Map<string, { x: number; y: number }> } {
  const level = childrenOf(h, parent).filter((e) => !guard.has(e.id));
  const stored = layoutLevel(level);
  const boxes = level.map((e) => sizeOf(h, e, guard));
  const size = new Map(boxes.map((b) => [b.id, b] as const));
  const order = level.map((e) => ({ id: e.id, x: stored.get(e.id)!.x, y: stored.get(e.id)!.y, h: stored.get(e.id)!.h }));
  return { boxes, at: packRows(order, size) };
}

function sizeOf(h: Hierarchy, e: BoardElement, guard: Set<string>): Sized {
  const own = rectOf(e, 0, 0);
  // A parent cycle cannot come from a validated board, but a box must never
  // contain itself: stop rather than recurse forever.
  const next = new Set(guard).add(e.id);
  const { boxes, at } = sizeLevel(h, e.id, next);
  if (!boxes.length) return { id: e.id, w: own.w, h: own.h, kids: [] };
  let w = 0, hh = 0;
  const kids = boxes.map((box) => {
    const p = at.get(box.id)!;
    w = Math.max(w, p.x + box.w);
    hh = Math.max(hh, p.y + box.h);
    return { box, x: p.x, y: p.y };
  });
  return {
    id: e.id,
    // Never narrower than the element itself, so a long name still fits its strip.
    w: Math.max(own.w, w + 2 * FRAME.pad),
    h: hh + 2 * FRAME.pad + FRAME.head,
    kids,
  };
}

/** Every element, parents before their children (the order to draw them in). */
export function layoutNested(h: Hierarchy): NestedBox[] {
  const out: NestedBox[] = [];
  const place = (s: Sized, x: number, y: number, depth: number) => {
    out.push({ id: s.id, rect: { x, y, w: s.w, h: s.h }, depth, group: s.kids.length > 0 });
    for (const k of s.kids) place(k.box, x + FRAME.pad + k.x, y + FRAME.head + FRAME.pad + k.y, depth + 1);
  };
  const { boxes, at } = sizeLevel(h, null, new Set());
  for (const b of boxes) {
    const p = at.get(b.id)!;
    place(b, p.x, p.y, 0);
  }
  return out;
}
