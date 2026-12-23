// Auto arrange with ELK: lays out what is on screen and returns the edits
// that store it. render/elkGraph.ts says what is laid out and how the answer
// is read; this runs ELK. ELK is big (about 1.6 MB), so it is loaded the
// first time someone asks for it, not with the app.
import type { ElkNode } from 'elkjs/lib/elk-api';
import type { Board } from '../types';
import type { FocusId, Hierarchy } from './model/hierarchy';
import type { EditOp } from './model/edits';
import { birdsEyeGraph, birdsEyePositions, levelGraphs, levelPositions } from './render/elkGraph';

/** Lays out one graph. */
export type RunElk = (graph: ElkNode) => Promise<ElkNode>;

let elk: Promise<{ layout: RunElk }> | null = null;

/** ELK itself, on the main thread: a board is small enough not to need a worker. */
export const runElk: RunElk = async (graph) => {
  elk ??= import('elkjs/lib/elk.bundled.js').then(({ default: ELK }) => {
    const e = new ELK();
    return { layout: (g: ElkNode) => e.layout(g) };
  });
  return (await elk).layout(graph);
};

/**
 * The edits that arrange what the view shows: new x/y for every level on
 * screen in the levels view (the focus and the inside of each box expanded
 * in place), or every element's `birdsEye` in bird's-eye.
 */
export async function autoArrangeOps(
  board: Board, h: Hierarchy, view: 'levels' | 'birdseye', focus: FocusId, open: ReadonlySet<string>, run: RunElk = runElk,
): Promise<EditOp[]> {
  if (view === 'birdseye') {
    const laid = await run(birdsEyeGraph(h, board));
    return [...birdsEyePositions(laid)].map(([id, at]) => ({ type: 'setBirdsEye', id, at }));
  }
  const levels = levelGraphs(h, board, focus, open);
  const laid = await Promise.all(levels.map((l) => run(l.graph)));
  return laid.flatMap((g, i) => [...levelPositions(g, levels[i].origin)].map(([id, p]): EditOp => ({ type: 'moveElement', id, x: p.x, y: p.y })));
}
