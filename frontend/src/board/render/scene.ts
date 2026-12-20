// Everything one zoom level draws, as plain data: boxes, edges and where the
// packet is. Both renderers consume this, so what is on screen is decided
// once and tested without a DOM.
import type { Board, BoardElement, NodeStyle } from '../../types';
import { getEntry } from '../catalog/registry';
import type { CatalogEntry } from '../catalog/types';
import {
  childrenOf, externalRepresentative, hasChildren, representative, type FocusId, type Hierarchy,
} from '../model/hierarchy';
import { edgeLabel, rollUp } from '../model/relations';
import type { Frame } from '../sim/trace';
import { center, exitPoint, lerpPoint, union, type Point, type Rect } from './geometry';
import { layoutExternals, layoutLevel } from './layout';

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
}

export interface SceneEdge {
  key: string;
  from: string;
  to: string;
  a: Point;
  b: Point;
  label: string;
  async: boolean;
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
  /** The frame's element when it cannot be seen from this level. */
  offscreen: string | null;
  bounds: Rect;
}

/** The visible box for an element at this level, inside or as a neighbour. */
function visibleFor(h: Hierarchy, id: string, focus: FocusId): string | null {
  return representative(h, id, focus) ?? externalRepresentative(h, id, focus);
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

export function buildScene(board: Board, h: Hierarchy, focus: FocusId, frame?: Frame, progress = 1): Scene {
  const anchor = (r: Rect) => anchorRect(r, board.nodeStyle);
  const level = childrenOf(h, focus);
  const rects = layoutLevel(level);
  const inner = union([...rects.values()]);

  const rolled = rollUp(h, board.relations, focus);
  const sides = new Map<string, 'left' | 'right'>();
  for (const e of rolled.edges) {
    if (rolled.externals.includes(e.from) && !sides.has(e.from)) sides.set(e.from, 'left');
    if (rolled.externals.includes(e.to)) sides.set(e.to, 'right');
  }
  const ext = layoutExternals(inner, rolled.externals.map((id) => ({ el: h.byId.get(id)!, side: sides.get(id) ?? 'right' })));
  for (const [id, r] of ext) rects.set(id, r);

  // Where the packet is at this frame.
  let packet: ScenePacket | null = null;
  let offscreen: string | null = null;
  let here: string | null = null;
  let inside: string | null = null;
  let activeRelation: string | undefined;
  if (frame) {
    const atVis = visibleFor(h, frame.at, focus);
    const moving = (frame.kind === 'send' || frame.kind === 'return' || frame.kind === 'descend' || frame.kind === 'enqueue') && frame.to;
    const toVis = moving ? visibleFor(h, frame.to!, focus) : null;
    activeRelation = frame.relationId;
    const base = { lane: frame.lane, error: !!frame.error, response: frame.packet.kind === 'response' };
    if (moving && atVis && toVis && atVis !== toVis && rects.has(atVis) && rects.has(toVis)) {
      packet = { ...base, pos: lerpPoint(center(anchor(rects.get(atVis)!)), center(anchor(rects.get(toVis)!)), progress) };
    } else {
      const where = moving && progress >= 0.5 && toVis ? toVis : atVis;
      const real = moving && progress >= 0.5 ? frame.to! : frame.at;
      if (where && rects.has(where)) {
        packet = { ...base, pos: center(anchor(rects.get(where)!)) };
        if (where === real) here = where;
        else inside = where;
      } else {
        offscreen = real;
      }
    }
  }

  const nodes: SceneNode[] = [...rects.entries()].map(([id, rect]) => {
    const el = h.byId.get(id)!;
    return {
      id, el, rect,
      entry: getEntry(el.catalogId),
      ghost: ext.has(id),
      hasChildren: hasChildren(h, id),
      packet: here === id ? 'here' : inside === id ? 'inside' : null,
      error: !!frame?.error && (here === id || inside === id),
    };
  });

  const edges: SceneEdge[] = rolled.edges
    .filter((e) => rects.has(e.from) && rects.has(e.to))
    .map((e) => {
      const ra = anchor(rects.get(e.from)!);
      const rb = anchor(rects.get(e.to)!);
      return {
        key: e.key, from: e.from, to: e.to,
        a: exitPoint(ra, center(rb)),
        b: exitPoint(rb, center(ra)),
        label: edgeLabel(e),
        async: e.async,
        external: e.external,
        relationIds: e.relationIds,
        active: !!activeRelation && e.relationIds.includes(activeRelation),
      };
    });

  return { focus, nodes, edges, packet, offscreen, bounds: union([...rects.values()]) };
}

/** The focus that shows elementId as a box: its parent. */
export function focusShowing(h: Hierarchy, elementId: string): FocusId {
  const p = h.byId.get(elementId)?.parentId;
  return p && h.byId.has(p) ? p : null;
}
