// Where to store a bird's-eye position so a box is drawn where it was put.
//
// `birdsEye` is relative to the parent frame's content, but the frame is laid
// out round its children: moving a child can grow the frame, and a layered
// level then re-centres the grown frame in its layer (and its parent in
// theirs). Storing "where the frame was + how far the pointer moved" then
// draws the box off the pointer, by however far its ancestors moved. So the
// offset is settled against the layout itself: lay out, measure the miss,
// correct by it, until the box lands on the target.
import type { Board, BoardElement } from '../../types';
import { buildHierarchy } from '../model/hierarchy';
import { MAX_COORD } from '../model/edits';
import type { Point } from './geometry';
import { FRAME, layoutNested } from './nested';

/** A settled position is usually found in two or three layouts; this bounds the rest. */
const TRIES = 8;

const stored = (p: Point): Point => ({
  x: Math.min(MAX_COORD, Math.max(0, Math.round(p.x))),
  y: Math.min(MAX_COORD, Math.max(0, Math.round(p.y))),
});

/**
 * How far the box moves per unit of offset on one axis, from the last two
 * tries: 1 when nothing above it moves, ½ when a frame re-centres round it.
 * Correcting by miss ÷ gain (a secant step) lands in one more try where
 * correcting by the miss alone would only halve it each time.
 */
const gain = (dAt: number, dDrawn: number) => {
  const g = dAt ? dDrawn / dAt : 1;
  return g > 0.05 ? g : 1;
};

/**
 * The `birdsEye` offset that draws element `id` with its top-left at `target`
 * (world units), starting from `guess`. `elements` must hold the element (a
 * new one included). Where the target cannot be reached — above or left of
 * the frame's content, which a frame never grows into — it gets as near as it
 * can.
 */
export function anchorBirdsEye(
  board: Pick<Board, 'layout' | 'relations'>,
  elements: readonly BoardElement[],
  id: string,
  target: Point,
  guess: Point,
): Point {
  let at = stored(guess);
  let last: { at: Point; drawn: Point } | null = null;
  for (let i = 0; i < TRIES; i++) {
    const placed = elements.map((e) => (e.id === id ? { ...e, birdsEye: at } : e));
    const box = layoutNested(buildHierarchy(placed), board).find((b) => b.id === id);
    if (!box) return at;
    const drawn = { x: box.rect.x, y: box.rect.y };
    const miss = { x: target.x - drawn.x, y: target.y - drawn.y };
    if (Math.abs(miss.x) < 0.5 && Math.abs(miss.y) < 0.5) return at;
    const gx = last ? gain(at.x - last.at.x, drawn.x - last.drawn.x) : 1;
    const gy = last ? gain(at.y - last.at.y, drawn.y - last.drawn.y) : 1;
    const next = stored({ x: at.x + miss.x / gx, y: at.y + miss.y / gy });
    if (next.x === at.x && next.y === at.y) return at;
    last = { at, drawn };
    at = next;
  }
  return at;
}

/**
 * The world point an offset `at` inside `parentId`'s content stands for, as
 * `board` is laid out now (on the board itself when `parentId` is null): the
 * spot a drop meant, before adding the box there moves the frame.
 */
export function contentPoint(board: Pick<Board, 'layout' | 'relations' | 'elements'>, parentId: string | null, at: Point): Point {
  const frame = parentId === null ? undefined : layoutNested(buildHierarchy(board.elements), board).find((b) => b.id === parentId);
  if (!frame) return at;
  return { x: frame.rect.x + FRAME.pad + at.x, y: frame.rect.y + FRAME.head + FRAME.pad + at.y };
}
