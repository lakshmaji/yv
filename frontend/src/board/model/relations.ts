// Relations are declared between the elements that actually talk, however
// deep. Looking at one level, each is drawn between the visible boxes that
// contain its endpoints — the standard C4 roll-up — and relations whose
// endpoints collapse into the same box disappear into it.
import type { BoardRelation } from '../../types';
import { externalRepresentative, representativeOpen, type FocusId, type Hierarchy } from './hierarchy';
import { MAX_PROTOCOL } from './limits';

const NONE: ReadonlySet<string> = new Set();

export interface VisibleEdge {
  key: string;
  from: string;
  to: string;
  relationIds: string[];
  protocols: string[];
  labels: string[];
  async: boolean;
  /** True when one end is outside the focused element (drawn as a ghost). */
  external: boolean;
}

export interface RolledUp {
  edges: VisibleEdge[];
  /** Elements outside the focus that connect into it, shown as ghosts. */
  externals: string[];
}

/**
 * The arrows drawn looking inside focus. `open` holds the boxes expanded in
 * place: a relation into one is drawn to the child that holds its end.
 */
export function rollUp(h: Hierarchy, relations: readonly BoardRelation[], focus: FocusId, open: ReadonlySet<string> = NONE): RolledUp {
  const edges = new Map<string, VisibleEdge>();
  const externals = new Set<string>();

  for (const r of relations) {
    let a = representativeOpen(h, r.from, focus, open);
    let b = representativeOpen(h, r.to, focus, open);
    let external = false;
    if (a === null && b === null) continue;
    if (a === null) {
      a = externalRepresentative(h, r.from, focus);
      external = true;
      if (a) externals.add(a);
    }
    if (b === null) {
      b = externalRepresentative(h, r.to, focus);
      external = true;
      if (b) externals.add(b);
    }
    if (!a || !b || a === b) continue;

    const key = `${a}->${b}`;
    const e = edges.get(key) ?? {
      key, from: a, to: b, relationIds: [], protocols: [], labels: [], async: false, external,
    };
    e.relationIds.push(r.id);
    if (r.protocol && !e.protocols.includes(r.protocol)) e.protocols.push(r.protocol);
    if (r.label && !e.labels.includes(r.label)) e.labels.push(r.label);
    e.async = e.async || r.mode === 'async';
    edges.set(key, e);
  }
  return { edges: [...edges.values()], externals: [...externals] };
}

/** Human label for a rolled-up edge: the label if one, else protocols, plus a count. */
export function edgeLabel(e: VisibleEdge): string {
  const base = e.labels.length === 1 ? e.labels[0] : e.protocols.join(' · ');
  return e.relationIds.length > 1 ? `${base}${base ? ' ' : ''}×${e.relationIds.length}` : base;
}

/**
 * A typed consumer-group name made into one Go accepts: letters, digits,
 * '.', '_' and '-', starting with a letter or digit, at most 64. Empty means
 * no group.
 */
export function groupName(raw: string): string | undefined {
  const v = raw.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 64);
  return v || undefined;
}

/**
 * A typed protocol made into one Go accepts: lowercase letters, digits, '+'
 * and '-', at most 16, so "HTTP/2" is "http2". Empty means none.
 */
export function protocolName(raw: string): string | undefined {
  return raw.toLowerCase().replace(/[^a-z0-9+-]+/g, '').slice(0, MAX_PROTOCOL) || undefined;
}
