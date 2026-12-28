import type { Rect } from '../render/geometry';

/** The floating panels drawn over the boxes, in the canvas's own pixels. */
export function panelsOver(canvas: Element): Rect[] {
  const o = canvas.getBoundingClientRect();
  return [...canvas.querySelectorAll('.style-panel, .board-legend')].map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  });
}
