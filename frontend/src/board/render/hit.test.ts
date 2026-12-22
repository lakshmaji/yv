import { describe, expect, it } from 'vitest';
import { applyHighlight } from './highlight';
import { distanceToSegment, edgeAt } from './hit';
import type { Scene, SceneEdge } from './scene';

describe('distanceToSegment', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 10, y: 0 };
  const cases = [
    { p: { x: 5, y: 0 }, want: 0 },
    { p: { x: 5, y: 3 }, want: 3 },
    { p: { x: -4, y: 3 }, want: 5 },
    { p: { x: 13, y: 4 }, want: 5 },
  ];
  it.each(cases)('$p', ({ p, want }) => expect(distanceToSegment(p, a, b)).toBeCloseTo(want));
  it('degenerate segment', () => expect(distanceToSegment({ x: 3, y: 4 }, a, a)).toBe(5));
});

describe('edgeAt', () => {
  const edge = (key: string, y: number): SceneEdge => ({
    key, from: 'a', to: 'b', a: { x: 0, y }, b: { x: 100, y }, points: [{ x: 0, y }, { x: 100, y }], label: '', async: false, external: false, relationIds: [key], active: false,
    look: { width: 'thin', dash: 'solid', start: 'none', end: 'triangle', round: false },
  });
  const scene = { edges: [edge('top', 0), edge('bottom', 20)] } as unknown as Scene;
  const cases = [
    { y: 1, want: 'top' },
    { y: 18, want: 'bottom' },
    // Half way between: the one drawn later, which is on top.
    { y: 10, want: 'bottom' },
    { y: 60, want: null },
  ];
  it.each(cases)('y=$y → $want', ({ y, want }) => expect(edgeAt(scene, { x: 50, y }, 10)?.key ?? null).toBe(want));
});

describe('edgeAt on a run two arrows share', () => {
  // Two arrows along the very same line: whichever is painted on top is the
  // one a press grabs, and selecting one paints it on top.
  const shared = (key: string): SceneEdge => ({
    key, from: 'a', to: 'b', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], label: '', async: false, external: false, relationIds: [key], active: false,
    look: { width: 'thin', dash: 'solid', start: 'none', end: 'triangle', round: false },
  });
  const both = { edges: [shared('A'), shared('B')], nodes: [] } as unknown as Scene;
  const cases: { name: string; lit: string | null; want: string }[] = [
    { name: 'nothing selected: the later one', lit: null, want: 'B' },
    { name: 'A selected: A', lit: 'A', want: 'A' },
    { name: 'B selected: B', lit: 'B', want: 'B' },
  ];
  it.each(cases)('$name', ({ lit, want }) => {
    const sc = applyHighlight(both, lit ? { edges: new Set([lit]), nodes: new Set() } : null);
    expect(edgeAt(sc, { x: 50, y: 1 }, 8)?.key).toBe(want);
  });
});

describe('edgeAt on a bent path', () => {
  const L = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  const bent = {
    key: 'bent', from: 'a', to: 'b', a: L[0], b: L[2], points: L, label: '', async: false, external: false, relationIds: ['bent'], active: false,
  } as SceneEdge;
  const scene = { edges: [bent] } as unknown as Scene;
  const cases: { name: string; p: { x: number; y: number }; want: string | null }[] = [
    { name: 'on the first run', p: { x: 50, y: 3 }, want: 'bent' },
    { name: 'on the second run', p: { x: 97, y: 60 }, want: 'bent' },
    // On the straight line from a to b, but nowhere near the drawn path.
    { name: 'on the chord, not the path', p: { x: 50, y: 50 }, want: null },
  ];
  it.each(cases)('$name', ({ p, want }) => expect(edgeAt(scene, p, 8)?.key ?? null).toBe(want));
});
