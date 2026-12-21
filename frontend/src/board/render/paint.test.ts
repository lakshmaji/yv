import { describe, expect, it } from 'vitest';
import { applyCamera, defaultTheme, paintEdges, paintPacket, type Paintable } from './paint';
import type { Scene, ScenePacket, SceneEdge } from './scene';

function recorder() {
  const calls: { fn: string; args: unknown[]; dash?: number[]; stroke?: unknown }[] = [];
  let dash: number[] = [];
  const ctx = new Proxy({ strokeStyle: '', fillStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1 } as Record<string, unknown>, {
    get(t, k: string) {
      if (k in t) return t[k];
      return (...args: unknown[]) => {
        if (k === 'setLineDash') dash = args[0] as number[];
        calls.push({ fn: k, args, dash: [...dash], stroke: t.strokeStyle });
        return k === 'measureText' ? { width: 10 } : undefined;
      };
    },
  }) as unknown as Paintable;
  return { ctx, calls };
}

const edge = (p: Partial<SceneEdge>): SceneEdge => ({
  key: 'a->b', from: 'a', to: 'b', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, label: '', async: false,
  external: false, relationIds: ['r'], active: false, ...p,
});
const scene = (edges: SceneEdge[], packet: Scene['packet'] = null, others: Scene['others'] = []): Scene => ({
  focus: null, nodes: [], edges, packet, others, offscreen: null, bounds: { x: 0, y: 0, w: 0, h: 0 },
});
const dot = (lane: number, extra: Partial<ScenePacket> = {}): ScenePacket => ({ lane, pos: { x: lane, y: 0 }, error: false, response: false, ...extra });

describe('paintEdges', () => {
  const cases: { name: string; e: SceneEdge; dashed: boolean; stroke: string; label: boolean }[] = [
    { name: 'sync edge', e: edge({}), dashed: false, stroke: defaultTheme.edge, label: false },
    { name: 'async edge is dashed', e: edge({ async: true }), dashed: true, stroke: defaultTheme.edge, label: false },
    { name: 'active edge is highlighted', e: edge({ active: true }), dashed: false, stroke: defaultTheme.edgeActive, label: false },
    { name: 'external edge is muted', e: edge({ external: true }), dashed: false, stroke: defaultTheme.edgeExternal, label: false },
    { name: 'labelled edge writes text', e: edge({ label: 'sql' }), dashed: false, stroke: defaultTheme.edge, label: true },
  ];
  it.each(cases)('$name', ({ e, dashed, stroke, label }) => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([e]));
    const line = calls.find((c) => c.fn === 'stroke')!;
    expect(line.dash!.length > 0).toBe(dashed);
    expect(line.stroke).toBe(stroke);
    expect(calls.some((c) => c.fn === 'fillText')).toBe(label);
    expect(calls.filter((c) => c.fn === 'save').length).toBe(calls.filter((c) => c.fn === 'restore').length);
  });
});

describe('paintPacket', () => {
  // Radii of the arcs drawn, in order: the stepped packet is a halo (14)
  // and a dot (7); another lane's packet is a lone small dot (5).
  const cases: { name: string; packet: Scene['packet']; others: ScenePacket[]; radii: number[] }[] = [
    { name: 'nothing without a packet', packet: null, others: [], radii: [] },
    { name: 'the stepped packet: halo and dot', packet: dot(0), others: [], radii: [14, 7] },
    { name: 'other lanes: small dots, under the stepped one', packet: dot(0), others: [dot(1), dot(2)], radii: [5, 5, 14, 7] },
    { name: 'other lanes alone', packet: null, others: [dot(3)], radii: [5] },
  ];
  it.each(cases)('$name', ({ packet, others, radii }) => {
    const { ctx, calls } = recorder();
    paintPacket(ctx, scene([], packet, others));
    expect(calls.filter((c) => c.fn === 'arc').map((c) => c.args[2])).toEqual(radii);
    expect(calls.filter((c) => c.fn === 'save').length).toBe(calls.filter((c) => c.fn === 'restore').length);
  });
});

describe('applyCamera', () => {
  it('scales by zoom and device pixel ratio', () => {
    const { ctx, calls } = recorder();
    applyCamera(ctx, { tx: 10, ty: 20, k: 2 }, 2);
    expect(calls[0]).toMatchObject({ fn: 'setTransform', args: [4, 0, 0, 4, 20, 40] });
  });
});
