// Automatic arrangement of one level: boxes in layers so arrows run one way.
//
// The classic layered (Sugiyama) recipe, cut down to what a board needs:
//   1. break cycles by reversing the edges a depth-first walk finds going
//      back, so a request/reply pair does not stop the level from layering;
//   2. put each box one layer after the furthest box that calls it
//      (longest path), so callers sit before callees;
//   3. order each layer by the average position of its neighbours in the
//      layer before (then after), a few sweeps each way, which untangles
//      most crossings;
//   4. turn layers and orders into coordinates, each layer centred on the
//      widest so the picture is balanced.
//
// Everything is deterministic: ties fall back to the order the boxes were
// given in, so the same board arranges the same way on every machine.
import type { Rect } from './geometry';

export type Direction = 'lr' | 'tb';

export interface ArrangeNode {
  id: string;
  w: number;
  h: number;
}

export interface ArrangeEdge {
  from: string;
  to: string;
}

/** Room between layers (for arrows and their labels) and between boxes in one. */
export const LAYER_GAP = 120;
export const ROW_GAP = 40;
const SWEEPS = 4;

/** Edges that close a cycle, found by a depth-first walk in input order. */
export function backEdges(ids: readonly string[], edges: readonly ArrangeEdge[]): Set<number> {
  const out = new Map<string, number[]>();
  edges.forEach((e, i) => out.set(e.from, [...(out.get(e.from) ?? []), i]));
  const state = new Map<string, 'open' | 'done'>();
  const back = new Set<number>();
  const visit = (v: string) => {
    state.set(v, 'open');
    for (const i of out.get(v) ?? []) {
      const w = edges[i].to;
      const s = state.get(w);
      if (s === 'open') back.add(i);
      else if (!s) visit(w);
    }
    state.set(v, 'done');
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  return back;
}

/** Each box's layer: one after the furthest box that reaches it. */
export function layers(ids: readonly string[], edges: readonly ArrangeEdge[]): Map<string, number> {
  const known = new Set(ids);
  const back = backEdges(ids, edges);
  const dag = edges.filter((e, i) => !back.has(i) && e.from !== e.to && known.has(e.from) && known.has(e.to));
  const preds = new Map<string, string[]>();
  for (const e of dag) preds.set(e.to, [...(preds.get(e.to) ?? []), e.from]);
  const layer = new Map<string, number>();
  const at = (v: string): number => {
    const got = layer.get(v);
    if (got !== undefined) return got;
    layer.set(v, 0); // a guard; the graph is acyclic by now
    const l = Math.max(-1, ...(preds.get(v) ?? []).map(at)) + 1;
    layer.set(v, l);
    return l;
  };
  for (const id of ids) at(id);
  return layer;
}

/** The order within each layer, by barycentre sweeps down and back up. */
export function orderLayers(ids: readonly string[], edges: readonly ArrangeEdge[], layer: ReadonlyMap<string, number>): string[][] {
  const depth = Math.max(-1, ...layer.values()) + 1;
  const rows: string[][] = Array.from({ length: depth }, () => []);
  for (const id of ids) rows[layer.get(id)!].push(id);

  // Each box's neighbours in the layers before and after, indexed once: the
  // sweeps ask for them again and again. Edge order is kept, so the
  // barycentres (and the ties they break) are what a scan of the edges gives.
  const up = new Map<string, string[]>(), down = new Map<string, string[]>();
  const link = (v: string, other: string) => {
    const lv = layer.get(v), lo = layer.get(other);
    if (lv === undefined || lo === undefined || lv === lo) return;
    const into = lo < lv ? up : down;
    const list = into.get(v);
    if (list) list.push(other);
    else into.set(v, [other]);
  };
  for (const e of edges) {
    if (e.from === e.to) continue;
    link(e.from, e.to);
    link(e.to, e.from);
  }
  const nbrs = (v: string, side: 'up' | 'down') => (side === 'up' ? up : down).get(v) ?? [];

  const sweep = (row: string[], fixed: string[], side: 'up' | 'down') => {
    const pos = new Map(fixed.map((id, i) => [id, i] as const));
    const was = new Map(row.map((id, i) => [id, i] as const));
    const key = new Map(row.map((v) => {
      const ps = nbrs(v, side).map((n) => pos.get(n)).filter((p): p is number => p !== undefined);
      // A box with no neighbours there keeps its place.
      return [v, ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : was.get(v)!] as const;
    }));
    row.sort((a, b) => key.get(a)! - key.get(b)! || was.get(a)! - was.get(b)!);
  };

  for (let s = 0; s < SWEEPS; s++) {
    for (let i = 1; i < rows.length; i++) sweep(rows[i], rows[i - 1], 'up');
    for (let i = rows.length - 2; i >= 0; i--) sweep(rows[i], rows[i + 1], 'down');
  }
  return rows;
}

/** Number of pairs of edges between adjacent layers that cross. */
export function crossings(rows: readonly string[][], edges: readonly ArrangeEdge[]): number {
  const where = new Map<string, [number, number]>();
  rows.forEach((r, l) => r.forEach((id, i) => where.set(id, [l, i])));
  const segs = edges.flatMap((e) => {
    const a = where.get(e.from), b = where.get(e.to);
    if (!a || !b || Math.abs(a[0] - b[0]) !== 1) return [];
    const [u, v] = a[0] < b[0] ? [a, b] : [b, a];
    return [{ l: u[0], p: u[1], q: v[1] }];
  });
  let n = 0;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i], t = segs[j];
      if (s.l === t.l && (s.p - t.p) * (s.q - t.q) < 0) n++;
    }
  }
  return n;
}

/**
 * Top-left corners for every box: layers along the direction (left to right
 * or top to bottom), each layer centred across it. The result starts at 0,0.
 */
export function layered(
  nodes: readonly ArrangeNode[],
  edges: readonly ArrangeEdge[],
  dir: Direction,
  gaps = { layer: LAYER_GAP, row: ROW_GAP },
): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  if (!nodes.length) return out;
  const ids = nodes.map((n) => n.id);
  const size = new Map(nodes.map((n) => [n.id, n] as const));
  const rows = orderLayers(ids, edges, layers(ids, edges));

  // "Along" runs from layer to layer; "across" runs within a layer.
  const along = (n: ArrangeNode) => (dir === 'lr' ? n.w : n.h);
  const across = (n: ArrangeNode) => (dir === 'lr' ? n.h : n.w);
  const thick = rows.map((r) => Math.max(...r.map((id) => along(size.get(id)!))));
  const span = rows.map((r) => r.reduce((s, id) => s + across(size.get(id)!), 0) + gaps.row * (r.length - 1));
  const widest = Math.max(...span);

  let a = 0;
  rows.forEach((r, l) => {
    let c = (widest - span[l]) / 2;
    for (const id of r) {
      const n = size.get(id)!;
      // Centre a thin box in its layer's thickness, so arrows meet it square.
      const off = (thick[l] - along(n)) / 2;
      out.set(id, dir === 'lr' ? { x: a + off, y: c } : { x: c, y: a + off });
      c += across(n) + gaps.row;
    }
    a += thick[l] + gaps.layer;
  });
  return out;
}

/** True when no two boxes overlap; used by tests and as a safety check. */
export function disjoint(rects: readonly Rect[]): boolean {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return false;
    }
  }
  return true;
}
