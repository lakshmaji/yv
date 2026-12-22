// Where a component dragged from the palette lands, as the store wants it:
// a world point turned into the level it goes on and its place there.
import { levelPoint, type OpenLayout } from './expand';
import { contains, type Point } from './geometry';
import { FRAME } from './nested';
import type { Scene } from './scene';

/**
 * Where a drag from the palette was released. In the levels view, `at` is a
 * stored x/y on the open level, or on the level of the box expanded in place
 * that took the drop (`parentId`). In bird's-eye, a point inside the content
 * of the frame `parentId` (null: the board's top level), as `birdsEye`
 * positions are.
 */
export type Drop =
  | { kind: 'level'; parentId?: string | null; at: Point }
  | { kind: 'birdseye'; parentId: string | null; at: Point };

/**
 * In the levels view (`levels`, its layout with the boxes expanded in place),
 * the level under the point and the stored x/y there. In bird's-eye (`levels`
 * null), the innermost frame under the point (frames are drawn parents first,
 * so the last hit is the deepest) and the point's place in that frame's
 * content.
 */
export function dropAt(levels: OpenLayout | null, scene: Pick<Scene, 'nodes'> | null, p: Point): Drop {
  if (levels) return { kind: 'level', ...levelPoint(levels, p) };
  const frame = (scene?.nodes ?? []).filter((n) => n.frame && contains(n.rect, p)).pop();
  if (!frame) return { kind: 'birdseye', parentId: null, at: p };
  return {
    kind: 'birdseye',
    parentId: frame.id,
    at: { x: p.x - frame.rect.x - FRAME.pad, y: p.y - frame.rect.y - FRAME.head - FRAME.pad },
  };
}
