// A size and timing baseline for the board viewer on the deepest sample (the
// AWS shop: four levels, 19 elements, 15 relations), logged on every run so a
// change made for speed can say what it changed — run before and after:
//
//   bunx vitest run --project integration src/board/viewer.baseline.int.test.ts
//
// The sizes are asserted exactly: a faster scene must still be the same
// scene. The times are only logged, and checked against a ceiling hundreds
// of times what they take, so a slow CI machine never fails the build; a
// regression shows in the log, not as a flaky test.
import { describe, expect, it } from 'vitest';
import { autoArrangeOps } from './autoArrange';
import { buildHierarchy } from './model/hierarchy';
import { rollUp } from './model/relations';
import { layoutOpen } from './render/expand';
import { clearRouteCache } from './render/route';
import { buildBirdsEyeScene, buildScene } from './render/scene';
import { sampleBoard } from './sample';

const board = sampleBoard('aws');
const h = buildHierarchy(board.elements);
const ALL_OPEN = new Set(['shop', 'eks', 'orders']);
// The samples draw straight arrows; orthogonal ones are routed round the
// boxes, the expensive path, so it is measured too.
const orthogonal = { ...board, edgeStyle: 'orthogonal' as const };
const cold = (fn: () => unknown) => () => {
  clearRouteCache();
  return fn();
};

/** Median and 95th percentile of `runs` timed calls, after `warm` untimed ones. */
async function time(fn: () => unknown, runs: number, warm = 3) {
  for (let i = 0; i < warm; i++) await fn();
  const ms: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    await fn();
    ms.push(performance.now() - t);
  }
  ms.sort((a, b) => a - b);
  const at = (q: number) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))];
  return { median: at(0.5), p95: at(0.95) };
}

describe('viewer baseline on the AWS sample', () => {
  it('sizes are what the viewer has always drawn', () => {
    const levels = buildScene(board, h, null, undefined, 1, [], ALL_OPEN);
    const birdsEye = buildBirdsEyeScene(board, h);
    const bent = buildScene(orthogonal, h, null, undefined, 1, [], ALL_OPEN);
    const sizes = {
      levelsNodes: levels.nodes.length,
      levelsEdges: levels.edges.length,
      levelsPoints: levels.edges.reduce((n, e) => n + e.points.length, 0),
      levelsFrames: levels.nodes.filter((n) => n.frame).length,
      birdsEyeNodes: birdsEye.nodes.length,
      birdsEyeEdges: birdsEye.edges.length,
      orthogonalPoints: bent.edges.reduce((n, e) => n + e.points.length, 0),
    };
    console.info(`[baseline] sizes ${JSON.stringify(sizes)}`);
    expect(sizes).toEqual({
      levelsNodes: 19, levelsEdges: 15, levelsPoints: 30, levelsFrames: 3, birdsEyeNodes: 19, birdsEyeEdges: 15, orthogonalPoints: 56,
    });
  });

  const cases: { name: string; runs: number; ceilingMs: number; fn: () => unknown }[] = [
    { name: 'layoutOpen, all open', runs: 200, ceilingMs: 50, fn: () => layoutOpen(h, null, ALL_OPEN) },
    { name: 'rollUp, all open', runs: 200, ceilingMs: 50, fn: () => rollUp(h, board.relations, null, ALL_OPEN) },
    { name: 'buildScene, top level', runs: 200, ceilingMs: 100, fn: () => buildScene(board, h, null) },
    { name: 'buildScene, all open', runs: 200, ceilingMs: 200, fn: () => buildScene(board, h, null, undefined, 1, [], ALL_OPEN) },
    { name: 'buildScene, all open, routes not cached', runs: 200, ceilingMs: 200, fn: cold(() => buildScene(board, h, null, undefined, 1, [], ALL_OPEN)) },
    { name: 'buildScene, all open, orthogonal', runs: 200, ceilingMs: 200, fn: () => buildScene(orthogonal, h, null, undefined, 1, [], ALL_OPEN) },
    { name: 'buildScene, all open, orthogonal, routes not cached', runs: 50, ceilingMs: 2000, fn: cold(() => buildScene(orthogonal, h, null, undefined, 1, [], ALL_OPEN)) },
    { name: 'buildBirdsEyeScene', runs: 200, ceilingMs: 200, fn: () => buildBirdsEyeScene(board, h) },
    { name: 'autoArrangeOps levels (ELK), all open', runs: 20, ceilingMs: 3000, fn: () => autoArrangeOps(board, h, 'levels', null, ALL_OPEN) },
    { name: 'autoArrangeOps bird’s-eye (ELK)', runs: 20, ceilingMs: 3000, fn: () => autoArrangeOps(board, h, 'birdseye', null, ALL_OPEN) },
  ];
  it.each(cases)('$name', async ({ name, runs, ceilingMs, fn }) => {
    const t = await time(fn, runs);
    console.info(`[baseline] ${name}: median ${t.median.toFixed(3)} ms, p95 ${t.p95.toFixed(3)} ms over ${runs} runs`);
    expect(t.median).toBeLessThan(ceilingMs);
  });
});
