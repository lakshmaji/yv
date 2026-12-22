// Bus arrows: orthogonal routing with edge bundling. Every arrow into one box
// from the same side runs along a shared trunk in the gap in front of that
// box, then fans out to its own port on the box's side, spread in the order
// of where the arrows come from, so they never cross on the way in:
//
//   S1 ──────┐
//   S2 ──────┤        ┌──────┐
//            ├────────┤      │
//   S3 ──────┤────────┤  T   │
//            └────────┤      │
//                     └──────┘
//
// Which side: whichever has the most of the arrow sources clear of the box
// on it. An arrow whose source is not on that side, or whose bus path would
// run through another box, keeps the ordinary bent route it was given, so a
// bus never crosses a box. Hand-drawn arrows never come here.
//
// Every side is worked out as the left one: the boxes are turned so that
// side faces left, routed, and the path turned back.
import type { Point, Rect } from './geometry';
import type { Obstacle, RouteEdge, Side } from './route';

/** Clear space a source must leave before the target's side to join its bus. */
export const BUS_GAP = 24;

interface Turn {
  rect: (r: Rect) => Rect;
  back: (p: Point) => Point;
}

// Each turn maps the given side onto the left one; `back` undoes it.
const TURNS: Record<Side, Turn> = {
  left: { rect: (r) => r, back: (p) => p },
  right: { rect: (r) => ({ x: -(r.x + r.w), y: r.y, w: r.w, h: r.h }), back: (p) => ({ x: -p.x, y: p.y }) },
  top: { rect: (r) => ({ x: r.y, y: r.x, w: r.h, h: r.w }), back: (p) => ({ x: p.y, y: p.x }) },
  bottom: { rect: (r) => ({ x: -(r.y + r.h), y: r.x, w: r.h, h: r.w }), back: (p) => ({ x: p.y, y: -p.x }) },
};
const SIDES: readonly Side[] = ['left', 'top', 'right', 'bottom'];

/** Source clear of the target's left side, with room for the trunk between. */
const leftOf = (s: Rect, t: Rect) => s.x + s.w <= t.x - BUS_GAP;

/** Does the segment p→q (horizontal or vertical) pass through the inside of r? */
function crosses(p: Point, q: Point, r: Rect): boolean {
  const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x);
  const y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
  return x0 < r.x + r.w && x1 > r.x && y0 < r.y + r.h && y1 > r.y;
}

/** Drops repeated points and the middle of three in a line. */
function tidy(ps: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of ps) {
    const last = out[out.length - 1];
    if (last && last.x === p.x && last.y === p.y) continue;
    const prev = out[out.length - 2];
    if (prev && last && ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y))) out.pop();
    out.push(p);
  }
  return out;
}

/** One target's bus on its left side, in turned coordinates. */
function leftBus(t: Rect, members: { key: string; s: Rect }[], blocks: (key: string) => Rect[]): Map<string, Point[]> {
  const out = new Map<string, Point[]>();
  const right = Math.max(...members.map((m) => m.s.x + m.s.w));
  // The trunk sits half way across the gap, so the runs into it and out of it
  // each get half the room.
  const trunk = Math.round((right + t.x) / 2);
  // Ports in the order the sources come, so the fan into the box never crosses.
  const order = [...members].sort((a, b) => a.s.y + a.s.h / 2 - (b.s.y + b.s.h / 2) || (a.key < b.key ? -1 : 1));
  order.forEach((m, i) => {
    const py = t.y + (t.h * (i + 1)) / (order.length + 1);
    // Leave the source level with its port when the source spans it, so the
    // arrow is one straight run; otherwise from the source's middle.
    const sy = py > m.s.y && py < m.s.y + m.s.h ? py : m.s.y + m.s.h / 2;
    const path = tidy([{ x: m.s.x + m.s.w, y: sy }, { x: trunk, y: sy }, { x: trunk, y: py }, { x: t.x, y: py }]);
    const walls = blocks(m.key);
    const clear = path.every((p, j) => j === 0 || walls.every((r) => !crosses(path[j - 1], p, r)));
    if (clear) out.set(m.key, path);
  });
  return out;
}

/**
 * Bus paths for the arrows that can take one, by key. An arrow missing from
 * the answer keeps whatever route it already has.
 */
export function busRoutes(edges: readonly RouteEdge[], obstacles: readonly Obstacle[]): Map<string, Point[]> {
  const out = new Map<string, Point[]>();
  const byTarget = new Map<string, RouteEdge[]>();
  for (const e of edges) byTarget.set(e.to, [...(byTarget.get(e.to) ?? []), e]);
  for (const group of byTarget.values()) {
    const target = group[0].b;
    // The side most of the sources are on; ties go to the earlier in SIDES.
    let best: { side: Side; members: RouteEdge[] } | null = null;
    for (const side of SIDES) {
      const turn = TURNS[side];
      const t = turn.rect(target);
      const members = group.filter((e) => e.from !== e.to && leftOf(turn.rect(e.a), t));
      if (members.length > (best?.members.length ?? 0)) best = { side, members };
    }
    if (!best) continue;
    const turn = TURNS[best.side];
    const t = turn.rect(target);
    const byKey = new Map(best.members.map((e) => [e.key, e] as const));
    // A bus goes round nothing: every box but its own two ends must be clear of it.
    const blocks = (key: string) => {
      const e = byKey.get(key)!;
      return obstacles.filter((o) => o.id !== e.from && o.id !== e.to).map((o) => turn.rect(o.rect));
    };
    const laid = leftBus(t, best.members.map((e) => ({ key: e.key, s: turn.rect(e.a) })), blocks);
    for (const [key, ps] of laid) out.set(key, ps.map(turn.back));
  }
  return out;
}
