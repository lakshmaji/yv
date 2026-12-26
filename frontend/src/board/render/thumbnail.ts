// A board's top level drawn small, for the project cards: rectangles and
// polylines from the same scene the canvas draws.
import type { Board, BoxColors } from '../../types';
import { buildHierarchy } from '../model/hierarchy';
import type { Rect } from './geometry';
import { buildScene } from './scene';

export interface Thumbnail {
  viewBox: string;
  boxes: { id: string; rect: Rect; kind?: string; colors?: BoxColors }[];
  lines: { key: string; points: string; color?: string }[];
}

/** World units of space left round the drawing. */
const MARGIN = 24;

/** Null for a board with nothing on it. */
export function thumbnail(board: Board): Thumbnail | null {
  const scene = buildScene(board, buildHierarchy(board.elements), null);
  if (!scene.nodes.length) return null;
  const { x, y, w, h } = scene.bounds;
  return {
    viewBox: `${x - MARGIN} ${y - MARGIN} ${w + MARGIN * 2} ${h + MARGIN * 2}`,
    boxes: scene.nodes.map((n) => ({ id: n.id, rect: n.rect, kind: n.entry?.kind, colors: n.colors })),
    lines: scene.edges.map((e) => ({ key: e.key, points: e.points.map((p) => `${p.x},${p.y}`).join(' '), color: e.color })),
  };
}
