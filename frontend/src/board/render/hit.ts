// Edges are pixels on a canvas, not elements, so clicking one is a distance
// test. Nodes need no equivalent: they are live HTML in both renderers.
import type { Point } from './geometry';
import type { Scene, SceneEdge } from './scene';

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Distance to the nearest run of a polyline. */
export function distanceToPath(p: Point, pts: readonly Point[]): number {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, distanceToSegment(p, pts[i - 1], pts[i]));
  return d;
}

/** The edge nearest to a world point, within tolerance (world units). */
export function edgeAt(scene: Scene, p: Point, tolerance: number): SceneEdge | null {
  let best: SceneEdge | null = null;
  let bestD = tolerance;
  for (const e of scene.edges) {
    const d = distanceToPath(p, e.points.length >= 2 ? e.points : [e.a, e.b]);
    // On a tie the edge drawn later wins: it is the one on top, and a
    // selected arrow is drawn last (applyHighlight), so a press on a run it
    // shares with another grabs the arrow the user is looking at.
    if (d <= bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}
