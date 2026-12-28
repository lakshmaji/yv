// Where the palette's click-to-add puts a card, and the view that shows it.
import { reveal, screenToWorld, type Camera, type Viewport } from '../render/camera';
import { CARD, openSpot } from '../render/drop';
import { levelPoint, type OpenLayout } from '../render/expand';
import type { Point, Rect } from '../render/geometry';

/** Panels floating over the canvas, which hide what is under them. */
const PANELS = '.style-panel, .tool-strip, .board-legend, .board-hud';

/**
 * The middle of the view, or the nearest spot to it clear of the drawn boxes
 * and the floating panels; panned to when it lies outside. `open` is the
 * levels view's layout (null in bird's-eye), whose boxes expanded in place push
 * what is drawn away from where it is stored.
 */
export function clickSpot(
  host: HTMLElement, camera: Camera, view: Viewport, boxes: readonly Rect[], open: OpenLayout | null,
): { at: Point; camera: Camera } {
  const frame = host.getBoundingClientRect();
  const panels = [...host.querySelectorAll(PANELS)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0)
    .map((r) => ({
      ...screenToWorld(camera, { x: r.left - frame.left, y: r.top - frame.top }),
      w: r.width / camera.k,
      h: r.height / camera.k,
    }));
  const within = { ...screenToWorld(camera, { x: 0, y: 0 }), w: view.w / camera.k, h: view.h / camera.k };
  const want = { x: within.x + (within.w - CARD.w) / 2, y: within.y + (within.h - CARD.h) / 2 };
  const spot = openSpot(want, [...boxes, ...panels], within);
  return {
    at: open ? levelPoint(open, { x: spot.x + CARD.w / 2, y: spot.y + CARD.h / 2 }, spot).at : spot,
    camera: reveal(camera, { ...spot, ...CARD }, view),
  };
}
