// Where a component dragged from the palette lands, as the store wants it:
// a world point turned into the level it goes on and its place there.
import { contains, type Point } from './geometry';
import { FRAME } from './nested';
import type { Scene } from './scene';

/**
 * Where a drag from the palette was released. `at` is a world point on the
 * open level, or, in bird's-eye, a point inside the content of the frame
 * `parentId` (null: the board's top level), as `birdsEye` positions are.
 */
export type Drop = { kind: 'level'; at: Point } | { kind: 'birdseye'; parentId: string | null; at: Point };

/**
 * In the levels view, a point on the open level. In bird's-eye, the innermost
 * frame under the point (frames are drawn parents first, so the last hit is
 * the deepest) and the point's place in that frame's content.
 */
export function dropAt(birdseye: boolean, scene: Pick<Scene, 'nodes'> | null, p: Point): Drop {
  if (!birdseye) return { kind: 'level', at: p };
  const frame = (scene?.nodes ?? []).filter((n) => n.frame && contains(n.rect, p)).pop();
  if (!frame) return { kind: 'birdseye', parentId: null, at: p };
  return {
    kind: 'birdseye',
    parentId: frame.id,
    at: { x: p.x - frame.rect.x - FRAME.pad, y: p.y - frame.rect.y - FRAME.head - FRAME.pad },
  };
}
