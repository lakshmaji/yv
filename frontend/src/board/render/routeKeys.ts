// The keyboard's way to draw an arrow by hand: what a key pressed on one of
// a selected arrow's handles does to its controls. The same edits a drag
// makes (render/connector.ts), so a route drawn either way is the same route.
import { dragRun, insertCorner, isHorizontal, moveCorner, moveEnd, removeCorner, spanMidpoints, type EdgeEdit, type Pins } from './connector';
import type { Point } from './geometry';

/** One of the handles RouteHandles draws. */
export type RouteHandle =
  | { kind: 'corner'; i: number }
  | { kind: 'insert'; i: number }
  | { kind: 'segment'; i: number }
  | { kind: 'end'; end: 'from' | 'to' };

/** A handle's stable name, so focus can find it again after an edit. */
export const handleId = (h: RouteHandle): string => (h.kind === 'end' ? `end:${h.end}` : `${h.kind}:${h.i}`);

/** World units an arrow key moves a handle; with Shift, one unit for fine work. */
export const NUDGE = 8;

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const plus = (p: Point, d: Point) => ({ x: p.x + d.x, y: p.y + d.y });

/** An edit a key makes: the new controls and pins, and the handle that should hold focus after it (none when the handle is gone). */
export interface RouteKeyEdit { controls: Point[]; pins: Pins; focus?: RouteHandle }

/**
 * The arrow's new controls and pins for `key` pressed on handle `h`, or
 * null when that key does nothing there (so it stays the board's):
 * arrows move a corner, an end (along its box) or a bent run (square to
 * itself); Enter or Space on a "+" adds a corner; Delete or Backspace on a
 * corner takes it away.
 */
export function routeKey(ed: EdgeEdit, h: RouteHandle, key: string, shift: boolean): RouteKeyEdit | null {
  const dir = ARROWS[key];
  const d = dir && { x: dir.x * (shift ? 1 : NUDGE), y: dir.y * (shift ? 1 : NUDGE) };
  const c = ed.controls;
  switch (h.kind) {
    case 'corner':
      if (h.i <= 0 || h.i >= c.length - 1) return null;
      if (d) return { controls: moveCorner(c, h.i, plus(c[h.i], d)), pins: ed.pins, focus: h };
      if (key === 'Delete' || key === 'Backspace') return { controls: removeCorner(c, h.i), pins: ed.pins };
      return null;
    case 'insert': {
      const mid = spanMidpoints(c, ed.path)[h.i];
      if (!mid || (key !== 'Enter' && key !== ' ')) return null;
      // Focus goes to the new corner, so the arrow keys move it next.
      return { controls: insertCorner(c, h.i, mid), pins: ed.pins, focus: { kind: 'corner', i: h.i + 1 } };
    }
    case 'segment': {
      // A run moves square to itself: along it, an arrow key does nothing.
      if (!d || h.i < 0 || h.i >= c.length - 1 || (isHorizontal(c, h.i) ? d.y === 0 : d.x === 0)) return null;
      const moved = dragRun(c, h.i, d, ed.a, ed.b);
      return { controls: moved.controls, pins: { from: true, to: true }, focus: { kind: 'segment', i: moved.run } };
    }
    case 'end': {
      if (!d) return null;
      const at = h.end === 'from' ? c[0] : c[c.length - 1];
      // As with a drag: the end moved stays put; a bent arrow keeps both.
      const pins = ed.style === 'orthogonal' ? { from: true, to: true } : { ...ed.pins, [h.end]: true };
      return { controls: moveEnd(c, h.end, h.end === 'from' ? ed.a : ed.b, plus(at, d)), pins, focus: h };
    }
  }
}
