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
  key: 'a->b', from: 'a', to: 'b', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
  label: '', async: false, external: false, relationIds: ['r'], active: false, ...p,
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
    { name: 'coloured edge uses its colour', e: edge({ color: '#d29922' }), dashed: false, stroke: '#d29922', label: false },
    { name: 'coloured edge keeps its colour when lit', e: edge({ color: '#d29922', active: true }), dashed: false, stroke: '#d29922', label: false },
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

describe('paintEdges along a path', () => {
  const bent = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 80 }, { x: 120, y: 80 }];
  const cases: { name: string; points: { x: number; y: number }[]; runs: number; head: { x: number; y: number }; label: { x: number; y: number } }[] = [
    { name: 'straight: one run', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], runs: 1, head: { x: 100, y: 0 }, label: { x: 50, y: -4 } },
    { name: 'bent: every run, head on the last', points: bent, runs: 3, head: { x: 120, y: 80 }, label: { x: 50, y: 50 - 4 } },
  ];
  it.each(cases)('$name', ({ points, runs, head, label }) => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([edge({ points, a: points[0], b: points[points.length - 1], label: 'x' })]));
    const firstStroke = calls.findIndex((c) => c.fn === 'stroke');
    expect(calls.slice(0, firstStroke).filter((c) => c.fn === 'lineTo')).toHaveLength(runs);
    // The arrowhead starts at the tip, after the line.
    const tip = calls.slice(firstStroke).find((c) => c.fn === 'moveTo')!;
    expect(tip.args).toEqual([head.x, head.y]);
    const text = calls.find((c) => c.fn === 'fillText')!;
    expect(text.args.slice(1)).toEqual([label.x, label.y]);
  });

  it('the arrowhead points along the last run', () => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([edge({ points: bent })]));
    const firstStroke = calls.findIndex((c) => c.fn === 'stroke');
    const [, l1, l2] = calls.slice(firstStroke).filter((c) => c.fn === 'moveTo' || c.fn === 'lineTo');
    // The last run heads right, so both barbs sit to the left of the tip.
    expect((l1.args[0] as number) < 120 && (l2.args[0] as number) < 120).toBe(true);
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
