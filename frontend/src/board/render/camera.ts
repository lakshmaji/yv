// screen = world * k + (tx, ty)
import type { Point, Rect } from './geometry';
import { lerp, overlaps } from './geometry';

export interface Camera { tx: number; ty: number; k: number }
export interface Viewport { w: number; h: number }

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 3;

export const identity: Camera = { tx: 0, ty: 0, k: 1 };

export function worldToScreen(c: Camera, p: Point): Point {
  return { x: p.x * c.k + c.tx, y: p.y * c.k + c.ty };
}

export function screenToWorld(c: Camera, p: Point): Point {
  return { x: (p.x - c.tx) / c.k, y: (p.y - c.ty) / c.k };
}

/** The camera that shows r centred in the viewport with padding, zoom clamped. */
export function fitRect(r: Rect, v: Viewport, padding = 48, maxZoom = 1.25): Camera {
  if (v.w <= 0 || v.h <= 0) return identity;
  const w = Math.max(r.w, 1);
  const h = Math.max(r.h, 1);
  const k = clampZoom(Math.min((v.w - 2 * padding) / w, (v.h - 2 * padding) / h, maxZoom));
  return { k, tx: v.w / 2 - (r.x + r.w / 2) * k, ty: v.h / 2 - (r.y + r.h / 2) * k };
}

/**
 * fitRect, keeping boxes out from under a panel in the bottom-left corner (the
 * legend): when one would land there, r is fitted into the height above it. A
 * panel taking half the view or more is not worth shrinking everything for.
 */
export function fitClear(r: Rect, boxes: readonly Rect[], v: Viewport, corner: { w: number; h: number }): Camera {
  const cam = fitRect(r, v);
  const under = (b: Rect) => {
    const at = worldToScreen(cam, b);
    return at.x < corner.w && at.y + b.h * cam.k > v.h - corner.h;
  };
  // With less height to show it in, the margins give way too.
  return corner.h < v.h / 2 && boxes.some(under) ? fitRect(r, { w: v.w, h: v.h - corner.h }, 16) : cam;
}

export function clampZoom(k: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(k) ? k : 1));
}

/** Zooms by factor keeping the world point under `at` (screen) fixed. */
export function zoomAt(c: Camera, at: Point, factor: number): Camera {
  const k = clampZoom(c.k * factor);
  const w = screenToWorld(c, at);
  return { k, tx: at.x - w.x * k, ty: at.y - w.y * k };
}

export function pan(c: Camera, dx: number, dy: number): Camera {
  return { ...c, tx: c.tx + dx, ty: c.ty + dy };
}

/** The camera panned no further than it takes to show r, `margin` from the edge. */
export function reveal(c: Camera, r: Rect, v: Viewport, margin = 24): Camera {
  if (v.w <= 0 || v.h <= 0) return c;
  // Screen pixels past each side; a rect wider than the view shows its start.
  const by = (lo: number, hi: number, size: number) => Math.max(margin - lo, Math.min(0, size - margin - hi));
  const a = worldToScreen(c, r);
  const b = worldToScreen(c, { x: r.x + r.w, y: r.y + r.h });
  return pan(c, by(a.x, b.x, v.w), by(a.y, b.y, v.h));
}

/**
 * `c` if all of r is in view and clear of `covers` (panels over the canvas, in
 * screen pixels), else moved, at the same zoom, to have r in the middle.
 */
export function centerOn(c: Camera, r: Rect, v: Viewport, covers: readonly Rect[] = [], margin = 24): Camera {
  if (v.w <= 0 || v.h <= 0) return c;
  const at = worldToScreen(c, r);
  const drawn = { x: at.x, y: at.y, w: r.w * c.k, h: r.h * c.k };
  const inView = drawn.x >= margin && drawn.y >= margin && drawn.x + drawn.w <= v.w - margin && drawn.y + drawn.h <= v.h - margin;
  if (inView && !covers.some((p) => overlaps(drawn, p))) return c;
  return pan(c, v.w / 2 - (drawn.x + drawn.w / 2), v.h / 2 - (drawn.y + drawn.h / 2));
}

/** Smoothstep easing for the drill-down tween. */
export const ease = (t: number) => t * t * (3 - 2 * t);

export function lerpCamera(a: Camera, b: Camera, t: number): Camera {
  const e = ease(Math.max(0, Math.min(1, t)));
  // Interpolating zoom geometrically keeps the motion even across scales.
  const k = a.k * Math.pow(b.k / a.k, e);
  return { k, tx: lerp(a.tx, b.tx, e), ty: lerp(a.ty, b.ty, e) };
}
