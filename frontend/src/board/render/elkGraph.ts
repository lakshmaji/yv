// Auto arrange: the board handed to ELK (Eclipse Layout Kernel) and its answer
// turned back into positions, both as plain data so they are tested without
// running ELK. ELK's layered algorithm places boxes so arrows run one way
// with few crossings, and it lays out nested frames as a whole.
//
// ELK answers asynchronously, and the scene is built every frame, so it is
// never a live layout: Auto arrange runs it once and stores what it says, as
// one undo step. What it writes depends on the view:
//
//   levels      each level on screen is arranged on its own (the open one,
//               and the level inside every box expanded in place) and gets
//               new x/y. Levels are arranged flat, not nested: an expanded
//               box pushes its neighbours aside by itself (render/expand.ts),
//               so laying them out round the grown frame as well would leave
//               the gap twice.
//   bird's-eye  every element at once, nested, and gets `birdsEye`: its
//               place inside its parent frame's content.
import type { ElkExtendedEdge, ElkNode, LayoutOptions } from 'elkjs/lib/elk-api';
import type { Board, BoardElement } from '../../types';
import { childrenOf, hasChildren, type FocusId, type Hierarchy } from '../model/hierarchy';
import type { Point } from './geometry';
import { layoutLevel, rectOf } from './layout';
import { FRAME, levelEdges } from './nested';

/** What the arrangement reads from the board. */
export type ElkBoard = Pick<Board, 'layout' | 'relations'>;

/** Room between layers (arrows and their labels run there) and between boxes in one. */
export const ELK_SPACING = { layer: 120, node: 40 };

function options(board: ElkBoard, nested = false): LayoutOptions {
  const flat: LayoutOptions = {
    // Ties keep the order the boxes are listed in, so the same board
    // arranges the same way on every machine. ELK refuses this in a graph
    // laid out across its frames.
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  };
  return {
    ...(nested ? {} : flat),
    'elk.algorithm': 'layered',
    'elk.direction': board.layout === 'layered-tb' ? 'DOWN' : 'RIGHT',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.spacing.nodeNode': String(ELK_SPACING.node),
    'elk.layered.spacing.nodeNodeBetweenLayers': String(ELK_SPACING.layer),
  };
}

/** One level to arrange in the levels view. */
export interface LevelGraph {
  parent: FocusId;
  graph: ElkNode;
  /** Where the level's boxes start now: the arrangement starts there too. */
  origin: Point;
}

/**
 * The levels on screen, each as its own flat graph: the focus, and the level
 * inside every box in `open` that is itself on screen.
 */
export function levelGraphs(h: Hierarchy, board: ElkBoard, focus: FocusId, open: ReadonlySet<string>): LevelGraph[] {
  const out: LevelGraph[] = [];
  const seen = new Set<FocusId>();
  const visit = (parent: FocusId) => {
    // A parent cycle cannot come from a validated board; never visit twice.
    if (seen.has(parent)) return;
    seen.add(parent);
    const level = childrenOf(h, parent);
    if (!level.length) return;
    const stored = layoutLevel(level);
    const rects = [...stored.values()];
    out.push({
      parent,
      origin: { x: Math.min(...rects.map((r) => r.x)), y: Math.min(...rects.map((r) => r.y)) },
      graph: {
        id: `level:${parent ?? ''}`,
        layoutOptions: options(board),
        children: level.map((e) => ({ id: e.id, width: stored.get(e.id)!.w, height: stored.get(e.id)!.h })),
        edges: levelEdges(h, board.relations, parent).map((e, i) => ({ id: `e${i}`, sources: [e.from], targets: [e.to] })),
      },
    });
    for (const e of level) if (open.has(e.id) && hasChildren(h, e.id)) visit(e.id);
  };
  visit(focus);
  return out;
}

/** New x/y for one arranged level: ELK's places, moved to start at the level's origin. */
export function levelPositions(laid: ElkNode, origin: Point): Map<string, Point> {
  const kids = laid.children ?? [];
  if (!kids.length) return new Map();
  const x0 = Math.min(...kids.map((k) => k.x ?? 0));
  const y0 = Math.min(...kids.map((k) => k.y ?? 0));
  return new Map(kids.map((k) => [k.id, {
    x: Math.round(origin.x + (k.x ?? 0) - x0),
    y: Math.round(origin.y + (k.y ?? 0) - y0),
  }]));
}

/**
 * Every element as one nested graph for the bird's-eye view: a group is a
 * node holding its children, padded as a frame is (render/nested.ts), and
 * every relation is an edge between its real ends, however deep.
 */
export function birdsEyeGraph(h: Hierarchy, board: ElkBoard): ElkNode {
  const opts = options(board, true);
  const padding = `[top=${FRAME.head + FRAME.pad},left=${FRAME.pad},bottom=${FRAME.pad},right=${FRAME.pad}]`;
  const node = (e: BoardElement, guard: ReadonlySet<string>): ElkNode => {
    const own = rectOf(e, 0, 0);
    const next = new Set(guard).add(e.id);
    const kids = childrenOf(h, e.id).filter((c) => !next.has(c.id));
    if (!kids.length) return { id: e.id, width: own.w, height: own.h };
    return {
      id: e.id,
      layoutOptions: { ...opts, 'elk.padding': padding, 'elk.nodeSize.minimum': `(${own.w},${own.h})` },
      children: kids.map((c) => node(c, next)),
    };
  };
  const edges: ElkExtendedEdge[] = board.relations
    .filter((r) => r.from !== r.to && h.byId.has(r.from) && h.byId.has(r.to))
    .map((r) => ({ id: r.id, sources: [r.from], targets: [r.to] }));
  return {
    id: 'board',
    // Arrows between boxes in different frames are laid out with the frames.
    layoutOptions: { ...opts, 'elk.hierarchyHandling': 'INCLUDE_CHILDREN', 'elk.padding': '[top=0,left=0,bottom=0,right=0]' },
    children: childrenOf(h, null).map((e) => node(e, new Set())),
    edges,
  };
}

/**
 * Each element's `birdsEye` from ELK's answer: its top-left inside its
 * parent frame's content (ELK measures children from the parent's corner,
 * padding included), or on the board at the top level.
 */
export function birdsEyePositions(laid: ElkNode): Map<string, Point> {
  const out = new Map<string, Point>();
  const walk = (n: ElkNode, inset: Point) => {
    for (const k of n.children ?? []) {
      out.set(k.id, {
        x: Math.max(0, Math.round((k.x ?? 0) - inset.x)),
        y: Math.max(0, Math.round((k.y ?? 0) - inset.y)),
      });
      walk(k, { x: FRAME.pad, y: FRAME.head + FRAME.pad });
    }
  };
  walk(laid, { x: 0, y: 0 });
  return out;
}
