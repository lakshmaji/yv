// Everything one zoom level draws, as plain data: boxes, edges and where the
// packet is. Both renderers consume this, so what is on screen is decided
// once and tested without a DOM.
import type { Board, BoardElement, BoxColors, NodeStyle } from '../../types';
import { boxColors, fillsByKind } from './boxColors';
import { getEntry } from '../catalog/registry';
import type { CatalogEntry } from '../catalog/types';
import {
  externalRepresentative, hasChildren, representativeOpen, type FocusId, type Hierarchy,
} from '../model/hierarchy';
import { edgeLabel, rollUp } from '../model/relations';
import type { Frame } from '../sim/trace';
import { edgeColor } from './colors';
import { center, lerpPoint, union, type Point, type Rect } from './geometry';
import { layoutOpen, type OpenLayout } from './expand';
import { layoutExternals } from './layout';
import { layoutNested } from './nested';
import type { EdgeEdit } from './connector';
import { common, editOf, edgeLook, type EdgeLook } from './edgeLook';
import { pointAlong, routeAll, type Obstacle, type RouteEdge } from './route';

export interface SceneNode {
  id: string;
  el: BoardElement;
  entry?: CatalogEntry;
  rect: Rect;
  /** Outside the focus: drawn faded, not editable here. */
  ghost: boolean;
  hasChildren: boolean;
  /** The packet is at this node itself, or somewhere inside it. */
  packet: 'here' | 'inside' | null;
  error: boolean;
  /** A group drawn as a frame round its children, at this depth: every group in bird's-eye, an expanded one in levels. */
  frame?: { depth: number };
  /** What dragging changes: bird's-eye's top-left inside the parent frame, or the levels view's stored x/y. */
  offset?: { x: number; y: number };
  /** Bird's-eye frames: the world point their children's offsets are measured from. */
  content?: Point;
  /** Off the selection's highlight: drawn faded. */
  dim?: boolean;
  /** At an end of a highlighted arrow. */
  linked?: boolean;
  /** Its colours, own or its level's; absent means the theme's. */
  colors?: BoxColors;
}

export interface SceneEdge {
  key: string;
  from: string;
  to: string;
  a: Point;
  b: Point;
  /** The whole path, a first and b last; two points for a straight arrow. */
  points: Point[];
  /** The arrow's colour; undefined draws the theme's neutral line. */
  color?: string;
  /** Set while something is selected: brought forward, or faded back. */
  emphasis?: 'focus' | 'dim';
  /**
   * An arrow standing for exactly one relation can be drawn by hand: what
   * its handles are and what they are measured against. A rolled-up arrow
   * (several relations) has none.
   */
  edit?: EdgeEdit;
  label: string;
  async: boolean;
  /** How the line and its ends are drawn. */
  look: EdgeLook;
  external: boolean;
  relationIds: string[];
  active: boolean;
}

export interface ScenePacket {
  lane: number;
  pos: Point;
  error: boolean;
  response: boolean;
}

export interface Scene {
  focus: FocusId;
  nodes: SceneNode[];
  edges: SceneEdge[];
  packet: ScenePacket | null;
  /**
   * Packets of the other lanes still running at this frame, drawn where each
   * last was — consumers of a fan-out working at the same time.
   */
  others: ScenePacket[];
  /** The frame's element when it cannot be seen from this level. */
  offscreen: string | null;
  bounds: Rect;
}

const NONE: ReadonlySet<string> = new Set();

/** The visible box for an element at this level, inside (through open boxes) or as a neighbour. */
function visibleFor(h: Hierarchy, id: string, focus: FocusId, open: ReadonlySet<string>): string | null {
  return representativeOpen(h, id, focus, open) ?? externalRepresentative(h, id, focus);
}

/**
 * The icon's square inside a box drawn in icon style: the .glyph-lg icon
 * (56px) plus its wrap's padding, at the top of the box with the name below.
 * Edges and the packet attach here, so a line ends at the icon instead of at
 * a box nobody can see. Keep in step with .node-card[data-style='icon'].
 */
export const ICON_ANCHOR = 64;

export function anchorRect(r: Rect, style: NodeStyle | undefined): Rect {
  if (style !== 'icon') return r;
  const size = Math.min(ICON_ANCHOR, r.w, r.h);
  return { x: r.x + (r.w - size) / 2, y: r.y + 2, w: size, h: size };
}

const isMoving = (f: Frame) =>
  (f.kind === 'send' || f.kind === 'return' || f.kind === 'descend' || f.kind === 'enqueue') && !!f.to;

/**
 * Where a packet is `t` of the way from one box to another: along the arrow
 * between them when there is one (backwards for a reply), else straight.
 */
function travel(edges: readonly SceneEdge[], from: string, to: string, relationId: string | undefined, a: Point, b: Point, t: number): Point {
  const fits = (e: SceneEdge) => (e.from === from && e.to === to) || (e.from === to && e.to === from);
  const e = edges.find((x) => fits(x) && !!relationId && x.relationIds.includes(relationId)) ?? edges.find(fits);
  if (!e) return lerpPoint(a, b, t);
  // From centre to centre, so a packet at rest and one setting off are in one place.
  return pointAlong([a, ...(e.from === from ? e.points : [...e.points].reverse()), b], t);
}

/**
 * The boxes' bounds grown to take in every arrow: a hand-drawn corner can
 * sit far outside the boxes, and Fit should still show it. A loop, not
 * Math.min(...), since a big board has more points than a call takes.
 */
function spanning(r: Rect, edges: readonly SceneEdge[]): Rect {
  let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
  for (const e of edges) {
    for (const p of e.points) {
      if (p.x < x0) x0 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x;
      if (p.y > y1) y1 = p.y;
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Every drawn arrow's path, in the style the board chose. */
function routed(board: Board, list: readonly RouteEdge[], obstacles: readonly Obstacle[]) {
  return routeAll(board.edgeStyle ?? 'straight', list, obstacles);
}

/**
 * Where a lane that is not being stepped rests: where its last frame took it.
 * Nudged round the point by lane, so several lanes at one element stay apart.
 */
function restingPacket(f: Frame, pos: Point | undefined): ScenePacket | null {
  if (!pos) return null;
  const a = f.lane * 2.4;
  return { lane: f.lane, error: !!f.error, response: f.packet.kind === 'response', pos: { x: pos.x + Math.cos(a) * 9, y: pos.y + Math.sin(a) * 9 } };
}

/**
 * One level, with the boxes in `open` expanded in place as frames round
 * their children (render/expand.ts). `layout` is layoutOpen's result for
 * the same inputs, when the caller already has it cached.
 */
export function buildScene(
  board: Board, h: Hierarchy, focus: FocusId, frame?: Frame, progress = 1, running: readonly Frame[] = [], open: ReadonlySet<string> = NONE,
  layout: OpenLayout = layoutOpen(h, focus, open),
): Scene {
  const laid = layout.boxes;
  const rects = new Map(laid.map((b) => [b.id, b.rect] as const));
  const frames = new Map(laid.flatMap((b) => (b.frame ? [[b.id, b.frame] as const] : [])));
  // Icon style shrinks a box to its icon; a frame stays the frame.
  const anchor = (id: string) => (frames.has(id) ? rects.get(id)! : anchorRect(rects.get(id)!, board.nodeStyle));
  const inner = union([...rects.values()]);

  const rolled = rollUp(h, board.relations, focus, open);
  const sides = new Map<string, 'left' | 'right'>();
  for (const e of rolled.edges) {
    if (rolled.externals.includes(e.from) && !sides.has(e.from)) sides.set(e.from, 'left');
    if (rolled.externals.includes(e.to)) sides.set(e.to, 'right');
  }
  const ext = layoutExternals(inner, rolled.externals.map((id) => ({ el: h.byId.get(id)!, side: sides.get(id) ?? 'right' })));
  for (const [id, r] of ext) rects.set(id, r);

  const relById = new Map(board.relations.map((r) => [r.id, r] as const));
  const drawn = rolled.edges.filter((e) => rects.has(e.from) && rects.has(e.to));
  const toRoute: RouteEdge[] = drawn.map((e) => {
    const r: RouteEdge = { key: e.key, from: e.from, to: e.to, a: anchor(e.from), b: anchor(e.to) };
    const route = e.relationIds.length === 1 ? relById.get(e.relationIds[0])?.route : undefined;
    if (route) r.route = route;
    const style = common(e.relationIds.flatMap((id) => relById.get(id) ?? []), 'edgeStyle');
    if (style) r.style = style;
    return r;
  });
  // Arrows go round the boxes; a frame is a place, not an obstacle.
  const paths = routed(board, toRoute, [...rects].filter(([id]) => !frames.has(id)).map(([id, rect]) => ({ id, rect })));
  const routeByKey = new Map(toRoute.map((r) => [r.key, r] as const));
  const lit = new Set([frame?.relationId, ...running.filter(isMoving).map((f) => f.relationId)].filter(Boolean));
  const edges: SceneEdge[] = drawn.map((e) => {
    const points = paths.get(e.key)!;
    const edge: SceneEdge = {
      key: e.key, from: e.from, to: e.to,
      a: points[0],
      b: points[points.length - 1],
      points,
      label: edgeLabel(e),
      async: e.async,
      look: edgeLook(e.relationIds.flatMap((id) => relById.get(id) ?? []), e.async, routeByKey.get(e.key)!.style ?? board.edgeStyle),
      external: e.external,
      relationIds: e.relationIds,
      active: e.relationIds.some((id) => lit.has(id)),
    };
    const color = edgeColor(e.relationIds.flatMap((id) => relById.get(id) ?? []), board.edgeColors);
    if (color) edge.color = color;
    if (e.relationIds.length === 1) edge.edit = editOf(board, routeByKey.get(e.key)!, e.relationIds[0], points);
    return edge;
  });

  // Where the packet is at this frame.
  let packet: ScenePacket | null = null;
  let offscreen: string | null = null;
  let here: string | null = null;
  let inside: string | null = null;
  if (frame) {
    const atVis = visibleFor(h, frame.at, focus, open);
    const toVis = isMoving(frame) ? visibleFor(h, frame.to!, focus, open) : null;
    const base = { lane: frame.lane, error: !!frame.error, response: frame.packet.kind === 'response' };
    if (toVis && atVis && atVis !== toVis && rects.has(atVis) && rects.has(toVis)) {
      const a = center(anchor(atVis));
      const b = center(anchor(toVis));
      packet = { ...base, pos: travel(edges, atVis, toVis, frame.relationId, a, b, progress) };
    } else {
      const late = isMoving(frame) && progress >= 0.5;
      const where = late && toVis ? toVis : atVis;
      const real = late ? frame.to! : frame.at;
      if (where && rects.has(where)) {
        packet = { ...base, pos: center(anchor(where)) };
        if (where === real) here = where;
        else inside = where;
      } else {
        offscreen = real;
      }
    }
  }

  const others = running.flatMap((f) => {
    const vis = visibleFor(h, isMoving(f) ? f.to! : f.at, focus, open);
    const p = restingPacket(f, vis && rects.has(vis) ? center(anchor(vis)) : undefined);
    return p ? [p] : [];
  });

  const offsets = new Map(laid.map((b) => [b.id, b.offset] as const));
  const nodes: SceneNode[] = [...rects.entries()].map(([id, rect]) => {
    const el = h.byId.get(id)!;
    const node: SceneNode = {
      id, el, rect,
      entry: getEntry(el.catalogId),
      ghost: ext.has(id),
      hasChildren: hasChildren(h, id),
      packet: here === id ? 'here' : inside === id ? 'inside' : null,
      error: !!frame?.error && (here === id || inside === id),
    };
    const at = offsets.get(id);
    if (at) node.offset = at;
    const f = frames.get(id);
    if (f) node.frame = f;
    const colors = boxColors(el, node.entry?.kind, node.hasChildren, fillsByKind(board));
    if (colors.fill || colors.stroke) node.colors = colors;
    return node;
  });

  return { focus, nodes, edges, packet, others, offscreen, bounds: spanning(union([...rects.values()]), edges) };
}

/**
 * Every element at once: groups as frames round their children, down to the
 * leaves. Nothing is rolled up — every box is on screen — so each relation is
 * drawn between its real endpoints, and the packet is always visible.
 */
export function buildBirdsEyeScene(board: Board, h: Hierarchy, frame?: Frame, progress = 1, running: readonly Frame[] = []): Scene {
  const boxes = layoutNested(h, board);
  const rects = new Map(boxes.map((b) => [b.id, b.rect] as const));
  const groups = new Map(boxes.filter((b) => b.group).map((b) => [b.id, b.depth] as const));
  // Icon style shrinks a leaf to its icon; a frame stays the frame.
  const anchor = (id: string) => (groups.has(id) ? rects.get(id)! : anchorRect(rects.get(id)!, board.nodeStyle));

  const drawn = board.relations.filter((r) => rects.has(r.from) && rects.has(r.to) && r.from !== r.to);
  // Arrows go round the leaves; a frame is a place, not an obstacle.
  const toRoute: RouteEdge[] = drawn.map((r) => {
    const x: RouteEdge = { key: r.id, from: r.from, to: r.to, a: anchor(r.from), b: anchor(r.to) };
    if (r.route) x.route = r.route;
    if (r.edgeStyle) x.style = r.edgeStyle;
    return x;
  });
  const paths = routed(board, toRoute, boxes.filter((b) => !b.group).map((b) => ({ id: b.id, rect: b.rect })));
  const routeById = new Map(toRoute.map((x) => [x.key, x] as const));
  const lit = new Set([frame?.relationId, ...running.filter(isMoving).map((f) => f.relationId)].filter(Boolean));
  const edges: SceneEdge[] = drawn.map((r) => {
    const points = paths.get(r.id)!;
    const edge: SceneEdge = {
      key: r.id, from: r.from, to: r.to,
      a: points[0],
      b: points[points.length - 1],
      points,
      label: r.label || r.protocol || '',
      async: r.mode === 'async',
      look: edgeLook([r], r.mode === 'async', r.edgeStyle ?? board.edgeStyle),
      external: false,
      relationIds: [r.id],
      active: lit.has(r.id),
    };
    const color = edgeColor([r], board.edgeColors);
    if (color) edge.color = color;
    edge.edit = editOf(board, routeById.get(r.id)!, r.id, points);
    return edge;
  });

  let packet: ScenePacket | null = null;
  let here: string | null = null;
  if (frame && rects.has(frame.at)) {
    const moving = isMoving(frame) && rects.has(frame.to!);
    const base = { lane: frame.lane, error: !!frame.error, response: frame.packet.kind === 'response' };
    const a = center(anchor(frame.at));
    packet = moving
      ? { ...base, pos: travel(edges, frame.at, frame.to!, frame.relationId, a, center(anchor(frame.to!)), progress) }
      : { ...base, pos: a };
    here = moving && progress >= 0.5 ? frame.to! : frame.at;
  }

  const others = running.flatMap((f) => {
    const id = isMoving(f) ? f.to! : f.at;
    const p = restingPacket(f, rects.has(id) ? center(anchor(id)) : undefined);
    return p ? [p] : [];
  });

  const nodes: SceneNode[] = boxes.map((b) => {
    const el = h.byId.get(b.id)!;
    const node: SceneNode = {
      id: b.id, el, rect: b.rect,
      entry: getEntry(el.catalogId),
      ghost: false,
      hasChildren: b.group,
      packet: here === b.id ? 'here' : null,
      error: !!frame?.error && here === b.id,
      offset: b.offset,
    };
    if (b.group) {
      node.frame = { depth: b.depth };
      node.content = b.content;
    }
    const colors = boxColors(el, node.entry?.kind, b.group, fillsByKind(board));
    if (colors.fill || colors.stroke) node.colors = colors;
    return node;
  });

  return { focus: null, nodes, edges, packet, others, offscreen: null, bounds: spanning(union(boxes.map((b) => b.rect)), edges) };
}

/** The focus that shows elementId as a box: its parent. */
export function focusShowing(h: Hierarchy, elementId: string): FocusId {
  const p = h.byId.get(elementId)?.parentId;
  return p && h.byId.has(p) ? p : null;
}
