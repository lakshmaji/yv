// Where a component dragged from the palette lands, as the store wants it:
// a world point turned into the level it goes on and its place there.
import type { BoardElement } from '../../types';
import { levelPoint, type OpenLayout } from './expand';
import { contains, overlaps, type Point, type Rect } from './geometry';
import { layoutLevel } from './layout';
import { FRAME } from './nested';
import type { Scene } from './scene';

/** A new card's size: a drop puts its middle under the pointer. */
export const CARD = { w: 200, h: 96 } as const;

/** Room left between a card added by click and its neighbours: enough for an
 *  arrow and its label. */
const GAP = 48;
/** How many cards out from the middle to look before giving up. */
const REACH = 6;

/**
 * Where a new box of `size` goes: at `want`, or on the nearest spot of a grid
 * of such boxes round it that no drawn box covers. A spot wholly inside
 * `within`, the part of the board in view, wins over a nearer one outside it.
 */
export function openSpot(
  want: Point, taken: readonly Rect[], within?: Rect, size: { w: number; h: number } = CARD,
): Point {
  const cells: { at: Point; far: number; down: number; right: number }[] = [];
  for (let i = -REACH; i <= REACH; i++) {
    for (let j = -REACH; j <= REACH; j++) {
      const dx = i * (size.w + GAP);
      const dy = j * (size.h + GAP);
      cells.push({ at: { x: want.x + dx, y: want.y + dy }, far: Math.hypot(dx, dy), down: dy, right: dx });
    }
  }
  // Nearest first; of two as near, the one below, then the one to the right.
  cells.sort((a, b) => a.far - b.far || b.down - a.down || b.right - a.right);
  const free = cells.filter(({ at }) => !taken.some((r) => overlaps({ x: at.x, y: at.y, w: size.w, h: size.h }, r)));
  const seen = within && (({ at }: { at: Point }) =>
    at.x >= within.x && at.y >= within.y && at.x + size.w <= within.x + within.w && at.y + size.h <= within.y + within.h);
  return ((seen && free.find(seen)) || free[0])?.at ?? want;
}

/** Where a copy of box `id` goes: the nearest spot to it on its level that no box covers. */
export function copySpot(level: readonly BoardElement[], id: string): Point {
  const drawn = layoutLevel(level);
  const from = drawn.get(id)!;
  return openSpot({ x: from.x, y: from.y }, [...drawn.values()], undefined, from);
}

/**
 * Where a drag from the palette was released, as the new card's top-left.
 * In the levels view, `at` is a stored x/y on the open level, or on the level
 * of the box expanded in place that took the drop (`parentId`). In
 * bird's-eye, a point inside the content of the frame `parentId` (null: the
 * board's top level), as `birdsEye` positions are.
 */
export type Drop =
  | { kind: 'level'; parentId?: string | null; at: Point }
  | { kind: 'birdseye'; parentId: string | null; at: Point };

/**
 * In the levels view (`levels`, its layout with the boxes expanded in place),
 * the level under the point and the stored x/y of a card centred on it. In bird's-eye (`levels`
 * null), the innermost frame under the point (frames are drawn parents first,
 * so the last hit is the deepest) and the point's place in that frame's
 * content.
 */
export function dropAt(levels: OpenLayout | null, scene: Pick<Scene, 'nodes'> | null, p: Point): Drop {
  // The pointer picks the level; the card's top-left is what is mapped onto
  // it. Centring after mapping would not do: a push between the two points
  // moves one and not the other.
  const corner = { x: p.x - CARD.w / 2, y: p.y - CARD.h / 2 };
  if (levels) return { kind: 'level', ...levelPoint(levels, p, corner) };
  const frame = (scene?.nodes ?? []).filter((n) => n.frame && contains(n.rect, p)).pop();
  if (!frame) return { kind: 'birdseye', parentId: null, at: corner };
  // A frame a child has grown up or left is drawn out past its content
  // origin, so the origin is not derivable from its rect.
  const origin = frame.content ?? { x: frame.rect.x + FRAME.pad, y: frame.rect.y + FRAME.head + FRAME.pad };
  return { kind: 'birdseye', parentId: frame.id, at: { x: corner.x - origin.x, y: corner.y - origin.y } };
}
