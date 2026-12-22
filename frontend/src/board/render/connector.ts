// Editing an arrow by hand, the way diagram editors do: pure functions from
// the path as drawn and a pointer movement to the path the user wants, and
// from that path to the `route` the relation keeps.
//
// A selected arrow is edited through its *controls*:
//
//   orthogonal         the path itself. Each run between two corners has a
//                      handle that moves it square to itself, as in draw.io;
//                      the first and last runs keep a short stub on their
//                      box, so an end stays put while its run moves.
//   straight, curved   the two ends and the user's corners. A corner moves
//                      freely, a faded dot half way along each span (on the
//                      line as drawn, so on the curve for a curved arrow)
//                      adds one, and a double-click takes one away. Straight
//                      corners are sharp; a curve passes smoothly through.
//
// Either end can be dragged round its box to any side. What is stored is
// relative: ends as a side and a fraction along it, corners as offsets from
// halfway between the two boxes' centres, so moving both boxes carries the
// arrow along and moving one keeps it attached.
import type { BoardPort, BoardRoute, EdgeStyle } from '../../types';
import { lerpPoint, type Point, type Rect } from './geometry';
import { distanceToSegment } from './hit';
import { midpointOf, pointAlong, portAt, portOn } from './route';

export interface Pins {
  from: boolean;
  to: boolean;
}

/** What the scene hands the canvas for an arrow that can be edited. */
export interface EdgeEdit {
  relationId: string;
  style: EdgeStyle;
  /** Ends first and last; see the file comment for what lies between. */
  controls: Point[];
  a: Rect;
  b: Rect;
  pins: Pins;
  /** The ends the relation's route pins now, kept while those ends stay put. */
  ports?: { from?: BoardPort; to?: BoardPort };
  /** The relation has a route: there is something to reset. */
  manual: boolean;
  /** The line as drawn: for a curve, the samples the controls lie on. */
  path: Point[];
}

/** Is the run from controls[i] to controls[i+1] horizontal? */
export const isHorizontal = (controls: readonly Point[], i: number) =>
  Math.abs(controls[i + 1].y - controls[i].y) <= Math.abs(controls[i + 1].x - controls[i].x);

/** The point of a side nearest p: where a dragged end lands. */
export function snapToBox(r: Rect, p: Point): Point {
  const x = Math.min(Math.max(p.x, r.x), r.x + r.w), y = Math.min(Math.max(p.y, r.y), r.y + r.h);
  switch (portAt(r, p).side) {
    case 'left': return { x: r.x, y };
    case 'right': return { x: r.x + r.w, y };
    case 'top': return { x, y: r.y };
    case 'bottom': return { x, y: r.y + r.h };
  }
}

const OUTWARD = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } } as const;

/** Length of the stub an end run keeps on its box when the run is dragged away. */
export const STUB = 16;

/**
 * The orthogonal path with run i moved square to itself by the
 * perpendicular part of d. A path that is a single run grows a detour; an
 * end run leaves a short stub on its box, so the end stays where it is and
 * the run goes wherever it is dragged.
 */
export function dragSegment(controls: readonly Point[], i: number, d: Point, a: Rect, b: Rect): Point[] {
  return dragRun(controls, i, d, a, b).controls;
}

/**
 * dragSegment, and the index the moved run has in the new path: a detour or
 * a stub adds points before it, so it is not always i. The keyboard needs it
 * to keep focus on the run it is moving.
 */
export function dragRun(controls: readonly Point[], i: number, d: Point, a: Rect, b: Rect): { controls: Point[]; run: number } {
  const n = controls.length;
  if (i < 0 || i >= n - 1) return { controls: [...controls], run: i };
  const across = isHorizontal(controls, i) ? { x: 0, y: d.y } : { x: d.x, y: 0 };
  const add = (p: Point, q: Point) => ({ x: p.x + q.x, y: p.y + q.y });
  if (n === 2) {
    const [p, q] = controls;
    const s = lerpPoint(p, q, 0.25), t = lerpPoint(p, q, 0.75);
    return { controls: [p, s, add(s, across), add(t, across), t, q], run: 2 };
  }
  const path = controls.map((p) => ({ ...p }));
  // Give an end run a stub to stay on its box by, if it is square to the
  // side it meets; the run to move is then an inner one.
  const stub = (end: Point, next: Point, r: Rect): Point | null => {
    const o = OUTWARD[portAt(r, end).side];
    const len = Math.hypot(next.x - end.x, next.y - end.y);
    const square = o.x !== 0 ? next.y === end.y && Math.sign(next.x - end.x) === o.x : next.x === end.x && Math.sign(next.y - end.y) === o.y;
    if (!square) return null;
    const k = Math.min(STUB, len / 2);
    return { x: end.x + o.x * k, y: end.y + o.y * k };
  };
  let j = i;
  if (i === 0) {
    const s = stub(path[0], path[1], a);
    // The stub, then a copy of its tip that moves with the run.
    if (s) { path.splice(1, 0, s, { ...s }); j = 2; }
  }
  if (j + 1 === path.length - 1) {
    const t = stub(path[path.length - 1], path[path.length - 2], b);
    if (t) path.splice(path.length - 1, 0, { ...t }, t);
  }
  // Ends stay put; an end run that is not square to its side (there is no
  // stub to keep) moves only its inner corner, which squares it up.
  const out = path.map((p) => ({ ...p }));
  if (j > 0) out[j] = add(path[j], across);
  if (j + 1 < out.length - 1) out[j + 1] = add(path[j + 1], across);
  return { controls: out, run: j };
}

/** Moves corner i (not an end) to p. */
export function moveCorner(controls: readonly Point[], i: number, p: Point): Point[] {
  if (i <= 0 || i >= controls.length - 1) return [...controls];
  return controls.map((q, k) => (k === i ? p : q));
}

/** Adds a corner at p on the span after controls[i]; it becomes corner i + 1. */
export function insertCorner(controls: readonly Point[], i: number, p: Point): Point[] {
  const k = Math.min(Math.max(i, 0), controls.length - 2) + 1;
  return [...controls.slice(0, k), p, ...controls.slice(k)];
}

/** Takes corner i (not an end) away. */
export function removeCorner(controls: readonly Point[], i: number): Point[] {
  if (i <= 0 || i >= controls.length - 1) return [...controls];
  return controls.filter((_, k) => k !== i);
}

/** Moves one end to the nearest point on its box's border. */
export function moveEnd(controls: readonly Point[], end: 'from' | 'to', r: Rect, p: Point): Point[] {
  const out = [...controls];
  out[end === 'from' ? 0 : out.length - 1] = snapToBox(r, p);
  return out;
}

/** The span of a path nearest p: the i of the run controls[i] → controls[i+1]. */
export function nearestSpan(controls: readonly Point[], p: Point): number {
  let best = 0, bestD = Infinity;
  for (let i = 0; i + 1 < controls.length; i++) {
    const d = distanceToSegment(p, controls[i], controls[i + 1]);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Half way along each span's chord. */
export const midpoints = (controls: readonly Point[]) =>
  controls.slice(1).map((q, i) => lerpPoint(controls[i], q, 0.5));

/**
 * Half way along each span of the line as drawn, where the add-a-corner
 * dots go. The drawn line passes through every control, so each span is the
 * stretch of path between the samples nearest its two controls; for a
 * straight arrow that is the chord, for a curve the point on the curve, so a
 * corner added there starts exactly where the line already is.
 */
export function spanMidpoints(controls: readonly Point[], path: readonly Point[]): Point[] {
  if (path.length < 2) return midpoints(controls);
  const at = controlIndices(controls, path);
  return controls.slice(1).map((q, i) => {
    const run = path.slice(at[i], at[i + 1] + 1);
    return run.length < 2 ? lerpPoint(controls[i], q, 0.5) : pointAlong(run, 0.5);
  });
}

/**
 * The span of the line as drawn that p is nearest: what a press on a curve
 * grabs. The chord of a curved span can lie far from the curve itself.
 */
export function spanAt(controls: readonly Point[], path: readonly Point[], p: Point): number {
  if (path.length < 2) return nearestSpan(controls, p);
  const at = controlIndices(controls, path);
  let best = 0, bestD = Infinity;
  for (let j = 0; j + 1 < path.length; j++) {
    const d = distanceToSegment(p, path[j], path[j + 1]);
    if (d < bestD) { bestD = d; best = j; }
  }
  // The span whose stretch of path holds that piece.
  let i = 0;
  while (i + 2 < at.length && best >= at[i + 1]) i++;
  return i;
}

/** Where each control lies on the drawn path, as sample indices, ends pinned to the ends. */
function controlIndices(controls: readonly Point[], path: readonly Point[]): number[] {
  // Walk the path forward, so a loop near an earlier control is not mistaken
  // for it. Each control after the first starts past the sample the one
  // before it took: two corners in one place are two samples on the drawn
  // line (with a loop between), not one, or that span would vanish.
  const at: number[] = [];
  let from = 0;
  for (const c of controls) {
    let best = from, bestD = Infinity;
    for (let j = from; j < path.length; j++) {
      const d = Math.hypot(path[j].x - c.x, path[j].y - c.y);
      if (d < bestD) { bestD = d; best = j; }
    }
    at.push(best);
    from = Math.min(best + 1, path.length - 1);
  }
  at[at.length - 1] = path.length - 1;
  at[0] = 0;
  return at;
}

/**
 * The port an end at p pins. An end the user did not move keeps the port it
 * had: at a box's corner two sides share the point, and re-deriving it would
 * quietly turn a pin on the top into one on the left.
 */
function portFor(r: Rect, p: Point, kept?: BoardPort): BoardPort {
  if (kept) {
    const q = portOn(r, kept.side, kept.at);
    if (Math.hypot(q.x - p.x, q.y - p.y) < 0.5) return kept;
  }
  return portAt(r, p);
}

/**
 * The route that draws `controls` between a and b: pinned ends as a side and
 * a fraction along it, the corners between as offsets from the midpoint.
 * Rounding is left to the edit, which is what the board stores.
 */
export function routeOf(
  controls: readonly Point[], a: Rect, b: Rect, pins: Pins, kept?: { from?: BoardPort; to?: BoardPort },
): BoardRoute {
  const m = midpointOf(a, b);
  const out: BoardRoute = {};
  if (pins.from) out.from = portFor(a, controls[0], kept?.from);
  if (pins.to) out.to = portFor(b, controls[controls.length - 1], kept?.to);
  const via = controls.slice(1, -1).map((p) => ({ x: p.x - m.x, y: p.y - m.y }));
  if (via.length) out.via = via;
  return out;
}
