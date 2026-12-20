// Which transforms run at a hop, and in what order. One fixed order, so a
// user can predict what a packet looks like at any point:
//
//   at an element:  board → each ancestor (outermost first) → the element → workflow
//   on a relation:  the relation's own transforms
//
// A transform on a "Payments" system therefore applies to every packet
// passing through any pod inside it.
import type { Board, Transform, Workflow } from '../../types';
import { ancestorsOf, type Hierarchy } from '../model/hierarchy';
import type { Scope } from '../model/scope';

export interface ResolvedTransform {
  transform: Transform;
  scope: Scope;
}

const enabled = (ts: Transform[] | undefined, scope: Scope): ResolvedTransform[] =>
  (ts ?? []).filter((t) => !t.disabled).map((transform) => ({ transform, scope }));

export function elementTransforms(b: Board, h: Hierarchy, elementId: string, workflow?: Workflow): ResolvedTransform[] {
  const out = enabled(b.transforms, { kind: 'board' });
  for (const id of ancestorsOf(h, elementId).reverse()) {
    out.push(...enabled(h.byId.get(id)?.transforms, { kind: 'element', id }));
  }
  out.push(...enabled(h.byId.get(elementId)?.transforms, { kind: 'element', id: elementId }));
  if (workflow) out.push(...enabled(workflow.transforms, { kind: 'workflow', id: workflow.id }));
  return out;
}

export function relationTransforms(b: Board, relationId: string): ResolvedTransform[] {
  const r = b.relations.find((x) => x.id === relationId);
  return enabled(r?.transforms, { kind: 'relation', id: relationId });
}

/** Where a transform is defined, for "jump to definition" in the inspector. */
export function findTransform(b: Board, transformId: string): ResolvedTransform | undefined {
  const scan = (ts: Transform[] | undefined, scope: Scope) => {
    const t = ts?.find((x) => x.id === transformId);
    return t ? { transform: t, scope } : undefined;
  };
  return (
    scan(b.transforms, { kind: 'board' }) ??
    b.elements.map((e) => scan(e.transforms, { kind: 'element', id: e.id })).find(Boolean) ??
    b.relations.map((r) => scan(r.transforms, { kind: 'relation', id: r.id })).find(Boolean) ??
    (b.workflows ?? []).map((w) => scan(w.transforms, { kind: 'workflow', id: w.id })).find(Boolean)
  );
}

/** Transforms attached directly at a scope (what the editor edits). */
export function transformsAt(b: Board, scope: Scope): Transform[] {
  switch (scope.kind) {
    case 'board':
      return b.transforms ?? [];
    case 'element':
      return b.elements.find((e) => e.id === scope.id)?.transforms ?? [];
    case 'relation':
      return b.relations.find((r) => r.id === scope.id)?.transforms ?? [];
    case 'workflow':
      return (b.workflows ?? []).find((w) => w.id === scope.id)?.transforms ?? [];
  }
}
