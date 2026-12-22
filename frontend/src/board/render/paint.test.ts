import { describe, expect, it } from 'vitest';
import { applyCamera, CORNER, dashFor, defaultTheme, paintEdges, paintPacket, runInto, tracePath, type Paintable } from './paint';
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
  label: '', async: false, external: false, relationIds: ['r'], active: false,
  look: { width: 'thin', dash: p.async ? 'dashed' : 'solid', start: 'none', end: 'triangle', round: false }, ...p,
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
    { name: 'a selected plain edge is highlighted', e: edge({ emphasis: 'focus', label: 'x' }), dashed: false, stroke: defaultTheme.edgeActive, label: true },
    { name: 'a dimmed edge loses its label', e: edge({ emphasis: 'dim', label: 'x' }), dashed: false, stroke: defaultTheme.edge, label: false },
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

describe('emphasis', () => {
  const cases: { name: string; e: SceneEdge; alpha: number; width: number; plate: boolean }[] = [
    { name: 'none', e: edge({ label: 'x' }), alpha: 1, width: 1.5, plate: false },
    { name: 'focus: opaque, wide, label on a plate', e: edge({ label: 'x', emphasis: 'focus' }), alpha: 1, width: 3.5, plate: true },
    { name: 'dim: faint', e: edge({ label: 'x', emphasis: 'dim' }), alpha: 0.1, width: 1.5, plate: false },
    { name: 'dim beats a colour', e: edge({ color: '#abc', emphasis: 'dim' }), alpha: 0.1, width: 1.5, plate: false },
  ];
  it.each(cases)('$name', ({ e, alpha, width, plate }) => {
    const { ctx, calls } = recorder();
    let seen: { alpha: number; width: number } | null = null;
    const spy = new Proxy(ctx, {
      get(t, k: string) {
        const v = (t as unknown as Record<string, unknown>)[k];
        if (k === 'stroke' && !seen) seen = { alpha: (t as unknown as { globalAlpha: number }).globalAlpha, width: (t as unknown as { lineWidth: number }).lineWidth };
        return v;
      },
      set(t, k: string, v) { (t as unknown as Record<string, unknown>)[k] = v; return true; },
    });
    paintEdges(spy, scene([e]));
    expect(seen).toEqual({ alpha, width });
    expect(calls.some((c) => c.fn === 'fillRect')).toBe(plate);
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

describe('arrow look', () => {
  const look = (x: Partial<SceneEdge['look']>): SceneEdge['look'] => ({ width: 'thin', dash: 'solid', start: 'none', end: 'triangle', round: false, ...x });
  const widths: { width: SceneEdge['look']['width']; want: number }[] = [
    { width: 'thin', want: 1.5 }, { width: 'bold', want: 3 }, { width: 'extra', want: 5 },
  ];
  it.each(widths)('$width is $want wide', ({ width, want }) => {
    const { ctx } = recorder();
    let seen = 0;
    const spy = new Proxy(ctx, {
      get(t, k: string) { if (k === 'stroke' && !seen) seen = (t as unknown as { lineWidth: number }).lineWidth; return (t as unknown as Record<string, unknown>)[k]; },
      set(t, k: string, v) { (t as unknown as Record<string, unknown>)[k] = v; return true; },
    });
    paintEdges(spy, scene([edge({ look: look({ width }) })]));
    expect(seen).toBe(want);
  });
  const dashes: { dash: SceneEdge['look']['dash']; want: number[] }[] = [
    { dash: 'solid', want: [] }, { dash: 'dashed', want: [6, 5] }, { dash: 'dotted', want: [0.1, 4] },
  ];
  it.each(dashes)('$dash', ({ dash, want }) => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([edge({ look: look({ dash }) })]));
    expect(calls.find((c) => c.fn === 'stroke')!.dash).toEqual(want);
  });
  it('a dash grows with a bold line', () => expect(dashFor('dashed', 3)).toEqual([12, 10]));

  // What each head adds after the line itself: closePath+fill, a stroke, an arc, a stroke, nothing.
  const heads: { name: string; l: Partial<SceneEdge['look']>; fills: number; arcs: number; strokes: number }[] = [
    { name: 'triangle at the end (the default)', l: {}, fills: 1, arcs: 0, strokes: 1 },
    { name: 'no heads at all', l: { end: 'none' }, fills: 0, arcs: 0, strokes: 1 },
    { name: 'an open arrow is stroked', l: { end: 'arrow' }, fills: 0, arcs: 0, strokes: 2 },
    { name: 'a dot is a filled arc', l: { end: 'dot' }, fills: 1, arcs: 1, strokes: 1 },
    { name: 'a bar is stroked', l: { end: 'bar' }, fills: 0, arcs: 0, strokes: 2 },
    { name: 'both ends', l: { start: 'dot', end: 'triangle' }, fills: 2, arcs: 1, strokes: 1 },
  ];
  it.each(heads)('$name', ({ l, fills, arcs, strokes }) => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([edge({ look: look(l) })]));
    expect(calls.filter((c) => c.fn === 'fill').length).toBe(fills);
    expect(calls.filter((c) => c.fn === 'arc').length).toBe(arcs);
    expect(calls.filter((c) => c.fn === 'stroke').length).toBe(strokes);
  });
  const still = [{ x: 40, y: 40 }, { x: 40, y: 40 }, { x: 40, y: 40 }];
  const zero: { name: string; l: Partial<SceneEdge['look']> }[] = [
    { name: 'triangle', l: {} },
    { name: 'dot at both ends', l: { start: 'dot', end: 'dot' } },
    { name: 'bar', l: { end: 'bar' } },
  ];
  it.each(zero)('a zero-length path draws no $name head', ({ l }) => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([edge({ points: still, look: look(l) })]));
    expect(calls.filter((c) => c.fn === 'fill' || c.fn === 'arc').length).toBe(0);
    expect(calls.filter((c) => c.fn === 'stroke').length).toBe(1);
  });
  it('a start head sits on the first point', () => {
    const { ctx, calls } = recorder();
    paintEdges(ctx, scene([edge({ look: look({ start: 'dot', end: 'none' }) })]));
    expect(calls.find((c) => c.fn === 'arc')!.args.slice(0, 2)).toEqual([0, 0]);
  });
});

describe('rounded corners', () => {
  const trace = (pts: { x: number; y: number }[], r: number) => {
    const calls: { fn: string; args: number[] }[] = [];
    const rec = (fn: string) => (...args: number[]) => { calls.push({ fn, args }); };
    tracePath({ moveTo: rec('moveTo'), lineTo: rec('lineTo'), arcTo: rec('arcTo') } as never, pts, r);
    return calls;
  };
  const elbow = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }];
  const cases: { name: string; pts: { x: number; y: number }[]; r: number; arcs: number[] }[] = [
    { name: 'an elbow: every corner round', pts: elbow, r: CORNER, arcs: [CORNER, CORNER] },
    { name: 'sharp: no arcs', pts: elbow, r: 0, arcs: [] },
    { name: 'a short run caps the radius at half of it', pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 6 }, { x: 200, y: 6 }], r: CORNER, arcs: [3, 3] },
    { name: 'a straight line has no corner', pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }], r: CORNER, arcs: [] },
  ];
  it.each(cases)('$name', ({ pts, r, arcs }) => {
    const calls = trace(pts, r);
    expect(calls.filter((c) => c.fn === 'arcTo').map((c) => c.args[4])).toEqual(arcs);
    // It still starts and ends where the line does.
    expect(calls[0]).toEqual({ fn: 'moveTo', args: [pts[0].x, pts[0].y] });
    expect(calls[calls.length - 1]).toEqual({ fn: 'lineTo', args: [pts[pts.length - 1].x, pts[pts.length - 1].y] });
  });
  it('an elbow edge is painted with arcs, a straight one without', () => {
    for (const round of [true, false]) {
      const { ctx, calls } = recorder();
      paintEdges(ctx, scene([edge({ points: elbow, look: { width: 'thin', dash: 'solid', start: 'none', end: 'triangle', round } })]));
      expect(calls.some((c) => c.fn === 'arcTo')).toBe(round);
    }
  });
});

describe('runInto', () => {
  const cases: { name: string; pts: { x: number; y: number }[]; want: { x: number; y: number } }[] = [
    { name: 'a bent path: the corner before the tip', pts: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 60 }], want: { x: 50, y: 0 } },
    { name: 'a corner on the pinned end: the run before it', pts: [{ x: 50, y: 300 }, { x: 50, y: 60 }, { x: 50, y: 60 }], want: { x: 50, y: 300 } },
    { name: 'every point the same: the first', pts: [{ x: 5, y: 5 }, { x: 5, y: 5 }], want: { x: 5, y: 5 } },
  ];
  it.each(cases)('$name', ({ pts, want }) => expect(runInto(pts)).toEqual(want));
});
