// The levels view with some boxes expanded in place: an open box is drawn as
// a frame round its own children, laid out as they are on their own level,
// so the user sees inside the boxes they chose without leaving the level
// (bird's-eye opens every box at once).
//
// An open frame is bigger than the box it replaces. Its neighbours are moved
// out of the way on screen only, never in the board: every box right of the
// box's old right edge moves right by however much wider it got, every box
// below its old bottom moves down by however much taller. The shift only ever
// grows with the stored coordinate, so two boxes apart on an axis stay apart,
// and nothing lands on a grown frame. With nothing open every box is exactly
// where layoutLevel puts it.
//
// Stored positions stay the truth: each box carries its own level's x/y as
// `offset`, which is what a drag changes; `rect` is only where it is drawn.
//
// A frame's content starts at its children's top-left as it was when the box
// was opened (`origins`), not as it is now. Otherwise dragging the leftmost
// child right would move the content corner with it and the child would sit
// still on screen while its x changed. Dragging a child past that corner
// still grows the frame.
import { childrenOf, hasChildren, type FocusId, type Hierarchy } from '../model/hierarchy';
import { contains, union, type Point, type Rect } from './geometry';
import { layoutLevel } from './layout';
import { FRAME } from './nested';

export interface OpenBox {
  id: string;
  /** Where it is drawn. */
  rect: Rect;
  /** Its stored x/y on its own level: what dragging it changes. */
  offset: Point;
  /** Expanded: drawn as a frame round its children, this many frames deep. */
  frame?: { depth: number };
}

/** One push: boxes at or past `at` on the axis move `by`. */
interface Step {
  at: number;
  by: number;
}

/** How a level's stored coordinates map to the world: pushed, then moved by d. */
interface Space {
  dx: number;
  dy: number;
  xs: Step[];
  ys: Step[];
}

export interface OpenLayout {
  focus: FocusId;
  /** Parents before their children: the order to draw them in. */
  boxes: OpenBox[];
  /** Per level on screen (the focus, and every open box): how to map back. */
  spaces: Map<FocusId, Space>;
}

const pushOf = (steps: readonly Step[], v: number) => steps.reduce((sum, s) => (v >= s.at ? sum + s.by : sum), 0);

/** Where a pinned origin is not given: the content starts at its top-left. */
const NO_ORIGINS: ReadonlyMap<string, Point> = new Map();

/** The top-left of a box's children on their own level: what opening it pins. */
export function contentOrigin(h: Hierarchy, id: string): Point | null {
  const rects = [...layoutLevel(childrenOf(h, id)).values()];
  if (!rects.length) return null;
  return { x: Math.min(...rects.map((r) => r.x)), y: Math.min(...rects.map((r) => r.y)) };
}

/** Every box of a level and below, in that level's own coordinates. */
function arrange(
  h: Hierarchy, parent: FocusId, open: ReadonlySet<string>, origins: ReadonlyMap<string, Point>, depth: number, guard: ReadonlySet<string>,
) {
  const level = childrenOf(h, parent).filter((e) => !guard.has(e.id));
  const stored = layoutLevel(level);
  const inner = new Map<string, ReturnType<typeof arrange>>();
  const size = new Map<string, { w: number; h: number }>();
  const corner = new Map<string, Point>();
  const xs: Step[] = [];
  const ys: Step[] = [];
  for (const e of level) {
    const s = stored.get(e.id)!;
    if (!open.has(e.id) || !hasChildren(h, e.id)) continue;
    // A parent cycle cannot come from a validated board, but a frame must
    // never hold itself: stop rather than recurse forever.
    const kids = arrange(h, e.id, open, origins, depth + 1, new Set(guard).add(e.id));
    if (!kids.boxes.length) continue;
    inner.set(e.id, kids);
    const b = kids.bounds;
    const pin = origins.get(e.id);
    const o = { x: Math.min(pin?.x ?? b.x, b.x), y: Math.min(pin?.y ?? b.y, b.y) };
    corner.set(e.id, o);
    const w = Math.max(s.w, b.x + b.w - o.x + 2 * FRAME.pad);
    const hh = Math.max(s.h, b.y + b.h - o.y + 2 * FRAME.pad + FRAME.head);
    size.set(e.id, { w, h: hh });
    if (w > s.w) xs.push({ at: s.x + s.w, by: w - s.w });
    if (hh > s.h) ys.push({ at: s.y + s.h, by: hh - s.h });
  }

  const boxes: OpenBox[] = [];
  const spaces = new Map<FocusId, Space>();
  for (const e of level) {
    const s = stored.get(e.id)!;
    const grown = size.get(e.id);
    const rect = { x: s.x + pushOf(xs, s.x), y: s.y + pushOf(ys, s.y), w: grown?.w ?? s.w, h: grown?.h ?? s.h };
    const box: OpenBox = { id: e.id, rect, offset: { x: s.x, y: s.y } };
    boxes.push(box);
    const kids = inner.get(e.id);
    const o = corner.get(e.id);
    if (!kids || !o) continue;
    box.frame = { depth };
    // The content's origin at the frame's content corner.
    const dx = rect.x + FRAME.pad - o.x;
    const dy = rect.y + FRAME.head + FRAME.pad - o.y;
    for (const k of kids.boxes) boxes.push({ ...k, rect: { ...k.rect, x: k.rect.x + dx, y: k.rect.y + dy } });
    for (const [id, sp] of kids.spaces) spaces.set(id, { ...sp, dx: sp.dx + dx, dy: sp.dy + dy });
  }
  spaces.set(parent, { dx: 0, dy: 0, xs, ys });
  const own = boxes.filter((b) => stored.has(b.id)).map((b) => b.rect);
  return { boxes, spaces, bounds: union(own) };
}

/**
 * The boxes the levels view draws looking inside `focus`, with the boxes in
 * `open` expanded in place, each frame's content starting at its pinned
 * origin in `origins` (contentOrigin when it was opened). An id in `open`
 * that is not on screen, or has nothing inside it, changes nothing.
 */
export function layoutOpen(
  h: Hierarchy, focus: FocusId, open: ReadonlySet<string>, origins: ReadonlyMap<string, Point> = NO_ORIGINS,
): OpenLayout {
  const { boxes, spaces } = arrange(h, focus, open, origins, 0, focus === null ? new Set() : new Set([focus]));
  return { focus, boxes, spaces };
}

/**
 * The stored coordinate a drawn one stands for, on one axis: the push undone.
 * A push opens a gap no stored coordinate is drawn in; a point inside one
 * goes to the nearer side of it: just before the pushed edge (drawn at the
 * gap's near side) or on it (drawn at the far side).
 */
function unpush(steps: readonly Step[], v: number): number {
  // Two boxes ending at the same edge push from it together: one gap.
  const merged = new Map<number, number>();
  for (const s of steps) merged.set(s.at, (merged.get(s.at) ?? 0) + s.by);
  let by = 0;
  for (const s of [...merged].map(([at, n]) => ({ at, by: n })).sort((a, b) => a.at - b.at)) {
    const near = s.at + by;
    if (v < near) break;
    if (v < near + s.by) return v - near < s.by / 2 ? s.at - 1 : s.at;
    by += s.by;
  }
  return v - by;
}

/**
 * The level a world point `p` is on (inside the deepest open frame under it,
 * else the focus) and where `point` (p itself unless given) is on that level,
 * in its stored coordinates. A component dropped at p, its top-left at
 * `point`, stores that as its x/y.
 */
export function levelPoint(layout: OpenLayout, p: Point, point: Point = p): { parentId: FocusId; at: Point } {
  // Parents come first, so the last frame holding the point is the deepest.
  const frame = layout.boxes.filter((b) => b.frame && contains(b.rect, p)).pop();
  const parentId = frame?.id ?? layout.focus;
  const sp = layout.spaces.get(parentId);
  if (!sp) return { parentId, at: point };
  return { parentId, at: { x: unpush(sp.xs, point.x - sp.dx), y: unpush(sp.ys, point.y - sp.dy) } };
}
