// The bird's-eye layout: every element at once, each group drawn as a frame
// around its children, down to the leaves.
//
// Positions on a board are stored per level (a child's x/y is relative to its
// own level, not to its parent's box), and a group's frame has to grow to
// hold its children, so the stored positions cannot simply be reused: two
// neighbours that sat side by side would overlap once they became frames.
// Each level is therefore arranged afresh, by the board's preset:
//
//   grid        the level's reading order — rows by stored y, then x —
//               packed into rows that cannot overlap;
//   layered-*   callers before callees (render/arrange.ts), using the
//               relations between the level's boxes, rolled up to them.
//
// An element the user dragged here keeps where they left it: `birdsEye` is
// its slot inside its parent frame's content area (or on the board, at the
// top level), and wins over the preset. It may be negative: a frame grows in
// whichever direction holds its children, up and left as well as right and
// down, so a box dragged above its siblings stays under the pointer and the
// frame's top edge follows it. The levels view's x/y are never touched: the
// two arrangements are independent.
import type { Board, BoardElement } from '../../types';
import { childrenOf, representative, type FocusId, type Hierarchy } from '../model/hierarchy';
import { layered } from './arrange';
import type { Point, Rect } from './geometry';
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
  /**
   * Its slot inside the parent's content area: what a drag stores as
   * `birdsEye`. The top-left of `rect` unless a child reaches above or left
   * of this box's content, which draws the frame that much further out.
   */
  offset: { x: number; y: number };
  /** World point its children's offsets are measured from. */
  content: Point;
}

/** What the layout reads from the board. */
export type Arrangement = Pick<Board, 'layout' | 'relations'>;

interface Sized {
  id: string;
  w: number;
  h: number;
  /** How far its children reach above and left of its content origin (≤ 0): its rect is drawn that far from its slot. */
  ox: number;
  oy: number;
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

/**
 * Arrows between the boxes of one level: each relation rolled up to the
 * children of `parent` that hold its ends, once per pair.
 */
export function levelEdges(h: Hierarchy, relations: Arrangement['relations'], parent: FocusId): { from: string; to: string }[] {
  const seen = new Set<string>();
  const out: { from: string; to: string }[] = [];
  for (const r of relations) {
    const from = representative(h, r.from, parent);
    const to = representative(h, r.to, parent);
    if (!from || !to || from === to || seen.has(`${from}\u0000${to}`)) continue;
    seen.add(`${from}\u0000${to}`);
    out.push({ from, to });
  }
  return out;
}

function placeLevel(h: Hierarchy, parent: FocusId, level: readonly BoardElement[], boxes: readonly Sized[], board: Arrangement) {
  // Every leaf has an empty level inside it; rolling every relation up to
  // nothing, once per leaf, is most of a layered layout's time.
  if (!level.length) return new Map<string, { x: number; y: number }>();
  // The presets space boxes by how far each reaches right of and below its
  // slot: a frame grown up or left is drawn over the gap before it, and
  // must not push the boxes after it along. A drag that pulls that reach in
  // (the only child moved left) lets the boxes after it close up, as any
  // box that shrinks does: the presets keep no memory of earlier places.
  const reach = boxes.map((b) => ({ id: b.id, w: b.w + b.ox, h: b.h + b.oy }));
  const size = new Map(reach.map((b) => [b.id, b] as const));
  let at: Map<string, { x: number; y: number }>;
  if (board.layout === 'layered-lr' || board.layout === 'layered-tb') {
    at = layered(reach, levelEdges(h, board.relations, parent), board.layout === 'layered-lr' ? 'lr' : 'tb', { layer: 3 * FRAME.gap, row: FRAME.gap });
  } else {
    const stored = layoutLevel(level);
    const order = level.map((e) => ({ id: e.id, x: stored.get(e.id)!.x, y: stored.get(e.id)!.y, h: stored.get(e.id)!.h }));
    at = packRows(order, size);
  }
  for (const e of level) if (e.birdsEye) at.set(e.id, { x: e.birdsEye.x, y: e.birdsEye.y });
  return at;
}

function sizeLevel(h: Hierarchy, parent: FocusId, guard: Set<string>, board: Arrangement): { boxes: Sized[]; at: Map<string, { x: number; y: number }> } {
  const level = childrenOf(h, parent).filter((e) => !guard.has(e.id));
  const boxes = level.map((e) => sizeOf(h, e, guard, board));
  return { boxes, at: placeLevel(h, parent, level, boxes, board) };
}

function sizeOf(h: Hierarchy, e: BoardElement, guard: Set<string>, board: Arrangement): Sized {
  const own = rectOf(e, 0, 0);
  // A parent cycle cannot come from a validated board, but a box must never
  // contain itself: stop rather than recurse forever.
  const next = new Set(guard).add(e.id);
  const { boxes, at } = sizeLevel(h, e.id, next, board);
  if (!boxes.length) return { id: e.id, w: own.w, h: own.h, ox: 0, oy: 0, kids: [] };
  // The content's extent from its origin: drawn rects, so a child's own
  // reach up or left counts too.
  let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  const kids = boxes.map((box) => {
    const p = at.get(box.id)!;
    x0 = Math.min(x0, p.x + box.ox);
    y0 = Math.min(y0, p.y + box.oy);
    x1 = Math.max(x1, p.x + box.ox + box.w);
    y1 = Math.max(y1, p.y + box.oy + box.h);
    return { box, x: p.x, y: p.y };
  });
  return {
    id: e.id,
    // Never narrower than the element itself, so a long name still fits its
    // strip, measured from the slot: growing left must not pull the right edge in.
    w: Math.max(own.w - x0, x1 - x0 + 2 * FRAME.pad),
    h: y1 - y0 + 2 * FRAME.pad + FRAME.head,
    ox: x0,
    oy: y0,
    kids,
  };
}

/** Every element, parents before their children (the order to draw them in). */
export function layoutNested(h: Hierarchy, board: Arrangement = { relations: [] }): NestedBox[] {
  const out: NestedBox[] = [];
  // (x, y) is the slot; the frame is drawn out from it by however far its
  // children reach up and left, and its content origin stays put.
  const place = (s: Sized, x: number, y: number, depth: number, offset: { x: number; y: number }) => {
    const content = { x: x + FRAME.pad, y: y + FRAME.head + FRAME.pad };
    out.push({ id: s.id, rect: { x: x + s.ox, y: y + s.oy, w: s.w, h: s.h }, depth, group: s.kids.length > 0, offset, content });
    for (const k of s.kids) place(k.box, content.x + k.x, content.y + k.y, depth + 1, { x: k.x, y: k.y });
  };
  const { boxes, at } = sizeLevel(h, null, new Set(), board);
  for (const b of boxes) {
    const p = at.get(b.id)!;
    place(b, p.x, p.y, 0, { x: p.x, y: p.y });
  }
  return out;
}

/**
 * New x/y for the boxes of one level in the levels view, by the board's
 * preset: grid packs the reading order into rows, layered puts callers
 * before callees. The result starts where the level's boxes already start,
 * so arranging does not send the level off screen.
 */
export function arrangeLevel(h: Hierarchy, board: Arrangement, parent: FocusId): Map<string, { x: number; y: number }> {
  const level = childrenOf(h, parent);
  if (!level.length) return new Map();
  const stored = layoutLevel(level);
  const sizes = level.map((e) => ({ id: e.id, w: stored.get(e.id)!.w, h: stored.get(e.id)!.h }));
  const at = board.layout === 'layered-lr' || board.layout === 'layered-tb'
    ? layered(sizes, levelEdges(h, board.relations, parent), board.layout === 'layered-lr' ? 'lr' : 'tb')
    : packRows(level.map((e) => ({ id: e.id, ...stored.get(e.id)! })), new Map(sizes.map((s) => [s.id, s] as const)), 60);
  const x0 = Math.min(...[...stored.values()].map((r) => r.x));
  const y0 = Math.min(...[...stored.values()].map((r) => r.y));
  return new Map([...at].map(([id, p]) => [id, { x: Math.round(x0 + p.x), y: Math.round(y0 + p.y) }]));
}
