import { describe, expect, it } from 'vitest';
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
    key, from: 'a', to: 'b', a: { x: 0, y }, b: { x: 100, y }, label: '', async: false, external: false, relationIds: [key], active: false,
  });
  const scene = { edges: [edge('top', 0), edge('bottom', 20)] } as unknown as Scene;
  const cases = [
    { y: 1, want: 'top' },
    { y: 18, want: 'bottom' },
    { y: 10, want: 'top' },
    { y: 60, want: null },
  ];
  it.each(cases)('y=$y → $want', ({ y, want }) => expect(edgeAt(scene, { x: 50, y }, 10)?.key ?? null).toBe(want));
});
