// The C4 tree over a board's flat element list. Built once per board change
// and queried by everything that needs "what is visible at this level".
import type { BoardElement, C4Level } from '../../types';

export const LEVELS: readonly C4Level[] = ['context', 'container', 'component', 'code'];

export function levelIndex(level: C4Level): number {
  return LEVELS.indexOf(level);
}

/** `null` is the board root: the level a board opens at. */
export type FocusId = string | null;

export interface Hierarchy {
  byId: ReadonlyMap<string, BoardElement>;
  children: ReadonlyMap<FocusId, readonly BoardElement[]>;
}

export function buildHierarchy(elements: readonly BoardElement[]): Hierarchy {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const children = new Map<FocusId, BoardElement[]>();
  for (const e of elements) {
    // A dangling parent puts the element at the root rather than losing it.
    const key = e.parentId && byId.has(e.parentId) ? e.parentId : null;
    const list = children.get(key) ?? [];
    list.push(e);
    children.set(key, list);
  }
  return { byId, children };
}

export function childrenOf(h: Hierarchy, id: FocusId): readonly BoardElement[] {
  return h.children.get(id) ?? [];
}

export function hasChildren(h: Hierarchy, id: string): boolean {
  return (h.children.get(id)?.length ?? 0) > 0;
}

export function parentOf(h: Hierarchy, id: string): FocusId {
  const p = h.byId.get(id)?.parentId;
  return p && h.byId.has(p) ? p : null;
}

/** Ancestors, nearest first. Stops on a cycle rather than looping. */
export function ancestorsOf(h: Hierarchy, id: string): string[] {
  const out: string[] = [];
  const seen = new Set([id]);
  for (let p = parentOf(h, id); p !== null && !seen.has(p); p = parentOf(h, p)) {
    out.push(p);
    seen.add(p);
  }
  return out;
}

/** Root → id, for breadcrumbs. Empty for the root itself. */
export function pathTo(h: Hierarchy, id: FocusId): BoardElement[] {
  if (id === null || !h.byId.has(id)) return [];
  return [...ancestorsOf(h, id).reverse(), id].map((x) => h.byId.get(x)!);
}

/** Whether id sits anywhere under ancestor (the root contains everything). */
export function isUnder(h: Hierarchy, id: string, ancestor: FocusId): boolean {
  if (ancestor === null) return h.byId.has(id);
  return ancestorsOf(h, id).includes(ancestor);
}

/**
 * The node that stands for id when looking inside focus: id itself or the
 * ancestor of id that is a direct child of focus. Null when id is not inside
 * focus at all.
 */
export function representative(h: Hierarchy, id: string, focus: FocusId): string | null {
  if (!h.byId.has(id)) return null;
  if (parentOf(h, id) === focus) return id;
  const chain = [id, ...ancestorsOf(h, id)];
  const i = chain.findIndex((x) => parentOf(h, x) === focus);
  return i >= 0 ? chain[i] : null;
}

/**
 * Like `representative`, but a box the user expanded in place shows its
 * children, so the walk goes on down through every open box: the deepest
 * box on screen that holds id. Each step lands strictly nearer id on its
 * ancestor chain, so it ends even on a malformed tree.
 */
export function representativeOpen(h: Hierarchy, id: string, focus: FocusId, open: ReadonlySet<string>): string | null {
  let rep = representative(h, id, focus);
  while (rep !== null && rep !== id && open.has(rep)) rep = representative(h, id, rep);
  return rep;
}

/**
 * For an element outside focus, the box that represents it in focus's
 * context: the ancestor of id that is a direct child of the lowest common
 * ancestor of id and focus. It is what C4 draws as an external neighbour.
 */
export function externalRepresentative(h: Hierarchy, id: string, focus: FocusId): string | null {
  if (focus === null || !h.byId.has(id) || isUnder(h, id, focus) || id === focus) return null;
  const focusLine = new Set<FocusId>([focus, ...ancestorsOf(h, focus), null]);
  const chain = [id, ...ancestorsOf(h, id)];
  for (const x of chain) {
    if (focusLine.has(parentOf(h, x))) return x;
  }
  return null;
}

export function subtreeIds(h: Hierarchy, id: string): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    if (out.has(cur)) continue;
    out.add(cur);
    for (const c of childrenOf(h, cur)) stack.push(c.id);
  }
  return out;
}

/** The level a new element gets inside parent: never shallower than it. */
export function clampLevel(wanted: C4Level, parentLevel: C4Level | null): C4Level {
  if (parentLevel === null) return wanted;
  return LEVELS[Math.max(levelIndex(wanted), levelIndex(parentLevel))];
}
