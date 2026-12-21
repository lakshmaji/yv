// What to bring forward when something is selected. On a board with a
// hundred arrows no routing makes every line followable at once, so the
// selection does it instead:
//
//   an arrow   that arrow (every arrow standing for the same relation) and
//              the two boxes it joins;
//   a box      every arrow in or out of it, or out of anything inside it,
//              and the boxes at their other ends.
//
// Everything else is dimmed, not hidden, so the picture keeps its shape.
// Frames are never dimmed: they are where things are, not what is connected.
import type { Hierarchy } from '../model/hierarchy';
import { subtreeIds } from '../model/hierarchy';
import type { Scope } from '../model/scope';
import type { Scene } from './scene';

export interface Highlight {
  edges: Set<string>;
  nodes: Set<string>;
}

export function highlightFor(scene: Scene, h: Hierarchy, sel: Scope | null): Highlight | null {
  if (!sel || (sel.kind !== 'relation' && sel.kind !== 'element')) return null;
  const edges = new Set<string>();
  const nodes = new Set<string>();
  if (sel.kind === 'relation') {
    for (const e of scene.edges) {
      if (!e.relationIds.includes(sel.id)) continue;
      edges.add(e.key);
      nodes.add(e.from).add(e.to);
    }
    // A relation not drawn at this level highlights nothing rather than
    // dimming everything for no visible reason.
    return edges.size ? { edges, nodes } : null;
  }
  if (!scene.nodes.some((n) => n.id === sel.id)) return null;
  const inside = h.byId.has(sel.id) ? subtreeIds(h, sel.id) : new Set([sel.id]);
  nodes.add(sel.id);
  for (const e of scene.edges) {
    if (!inside.has(e.from) && !inside.has(e.to)) continue;
    edges.add(e.key);
    nodes.add(e.from).add(e.to);
  }
  return { edges, nodes };
}

/**
 * The scene with the highlight applied: lit arrows marked `focus`, the rest
 * `dim`, and boxes off the highlight `dim`. Lit arrows are moved last so
 * they paint over the dimmed ones they cross.
 */
export function applyHighlight(scene: Scene, hl: Highlight | null): Scene {
  if (!hl) return scene;
  const edges = scene.edges.map((e) => ({ ...e, emphasis: hl.edges.has(e.key) ? ('focus' as const) : ('dim' as const) }));
  edges.sort((a, b) => Number(a.emphasis === 'focus') - Number(b.emphasis === 'focus'));
  const nodes = scene.nodes.map((n) => (n.frame || hl.nodes.has(n.id) ? { ...n, linked: hl.nodes.has(n.id) } : { ...n, dim: true }));
  return { ...scene, edges, nodes };
}
