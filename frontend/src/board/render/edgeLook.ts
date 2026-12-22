// How an arrow is drawn and how it is edited, from the relations it stands
// for. Shared by both scenes and by the arrow panel.
import type { ArrowHead, Board, BoardRelation, EdgeStyle, StrokeStyle, StrokeWidth } from '../../types';
import type { EdgeEdit } from './connector';
import type { Point } from './geometry';
import { viaOf, type RouteEdge } from './route';

export interface EdgeLook {
  width: 'thin' | StrokeWidth;
  dash: StrokeStyle;
  start: ArrowHead;
  end: ArrowHead;
  /** An elbow's corners are drawn round; a straight arrow's stay sharp. */
  round: boolean;
}

/** The one value every relation agrees on, else undefined. */
export function common<K extends keyof BoardRelation>(rels: readonly BoardRelation[], k: K): BoardRelation[K] | undefined {
  const v = rels[0]?.[k];
  return rels.every((r) => r[k] === v) ? v : undefined;
}

/**
 * How an arrow is drawn: its relations' choices, where they agree (a
 * rolled-up arrow stands for several), else the defaults — thin, dashed
 * when async, no start head and a triangle at the end.
 */
export function edgeLook(rels: readonly BoardRelation[], async: boolean, shape?: EdgeStyle): EdgeLook {
  return {
    width: common(rels, 'strokeWidth') ?? 'thin',
    dash: common(rels, 'strokeStyle') ?? (async ? 'dashed' : 'solid'),
    start: common(rels, 'startHead') ?? 'none',
    end: common(rels, 'endHead') ?? 'triangle',
    round: shape === 'orthogonal' || shape === 'bus',
  };
}

/**
 * The handles of an arrow drawn for one relation. Orthogonal arrows are
 * edited run by run, so their controls are the path; straight and curved
 * ones through their ends and the user's corners.
 */
export function editOf(board: Board, r: RouteEdge, relationId: string, points: Point[]): EdgeEdit {
  const own = r.style ?? board.edgeStyle ?? 'straight';
  // A bus arrow is edited as the bent arrow it is: run by run. Reshaped by
  // hand, it leaves its bus and keeps the user's path.
  const style = own === 'bus' ? 'orthogonal' : own;
  const ends = [points[0], points[points.length - 1]];
  return {
    relationId, style, a: r.a, b: r.b,
    controls: style === 'orthogonal' ? points.map((p) => ({ ...p })) : [ends[0], ...viaOf(r), ends[1]],
    pins: { from: !!r.route?.from, to: !!r.route?.to },
    ports: { from: r.route?.from, to: r.route?.to },
    manual: !!r.route,
    path: points,
  };
}
