// Every change to a design is one of these, applied by a pure reducer, so the
// editor gets undo and redo by keeping the documents it has seen.
import type { DesignDoc, DesignItem, DesignStroke, DesignText } from './doc';

export type DesignEdit =
  | { type: 'add'; item: DesignItem }
  | { type: 'remove'; ids: string[] }
  | { type: 'move'; ids: string[]; dx: number; dy: number }
  | { type: 'update'; id: string; patch: Partial<Omit<DesignStroke, 'kind' | 'id'>> | Partial<Omit<DesignText, 'kind' | 'id'>> }
  | { type: 'raise'; id: string; to: 'front' | 'back' }
  | { type: 'background'; color?: string }
  | { type: 'clear' };

function moveItem(it: DesignItem, dx: number, dy: number): DesignItem {
  if (it.kind === 'text') return { ...it, x: it.x + dx, y: it.y + dy };
  return { ...it, points: it.points.map((v, i) => v + (i % 2 ? dy : dx)) };
}

/** The document after e: doc itself when e changes nothing, so it is no undo step. */
export function applyDesignEdit(doc: DesignDoc, e: DesignEdit): DesignDoc {
  switch (e.type) {
    case 'add':
      return { ...doc, items: [...doc.items, e.item] };
    case 'remove': {
      const drop = new Set(e.ids);
      const items = doc.items.filter((it) => !drop.has(it.id));
      return items.length === doc.items.length ? doc : { ...doc, items };
    }
    case 'move': {
      const ids = new Set(e.ids);
      if (!(e.dx || e.dy) || !doc.items.some((it) => ids.has(it.id))) return doc;
      return { ...doc, items: doc.items.map((it) => (ids.has(it.id) ? moveItem(it, e.dx, e.dy) : it)) };
    }
    case 'update': {
      const it = doc.items.find((x) => x.id === e.id);
      if (!it || Object.entries(e.patch).every(([k, v]) => Reflect.get(it, k) === v)) return doc;
      return { ...doc, items: doc.items.map((x) => (x === it ? ({ ...x, ...e.patch } as DesignItem) : x)) };
    }
    case 'raise': {
      const it = doc.items.find((x) => x.id === e.id);
      if (!it || it === doc.items[e.to === 'front' ? doc.items.length - 1 : 0]) return doc;
      const rest = doc.items.filter((x) => x.id !== e.id);
      return { ...doc, items: e.to === 'front' ? [...rest, it] : [it, ...rest] };
    }
    case 'background': {
      if ((e.color || undefined) === doc.background) return doc;
      const { background: _old, ...rest } = doc;
      return e.color ? { ...rest, background: e.color } : rest;
    }
    case 'clear':
      return doc.items.length ? { ...doc, items: [] } : doc;
  }
}

export interface DesignHistory {
  past: DesignDoc[];
  present: DesignDoc;
  future: DesignDoc[];
  /** What the last step was part of; another edit with the same key joins it. */
  lastKey?: string;
}

export const MAX_UNDO = 200;

export const startDesignHistory = (doc: DesignDoc): DesignHistory => ({ past: [], present: doc, future: [] });

export function commitDesign(h: DesignHistory, e: DesignEdit, key?: string): DesignHistory {
  const next = applyDesignEdit(h.present, e);
  if (next === h.present) return h;
  if (key && key === h.lastKey) return { ...h, present: next, future: [] };
  return { past: [...h.past, h.present].slice(-MAX_UNDO), present: next, future: [], lastKey: key };
}

export function undoDesign(h: DesignHistory): DesignHistory {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redoDesign(h: DesignHistory): DesignHistory {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

/** The topmost item under a point, within tolerance (design units). */
export function hitItem(doc: DesignDoc, x: number, y: number, tolerance = 3, measure?: (t: Extract<DesignItem, { kind: 'text' }>) => number): DesignItem | null {
  for (let i = doc.items.length - 1; i >= 0; i--) {
    const it = doc.items[i];
    if (it.kind === 'text') {
      const w = measure ? measure(it) : it.text.length * it.size * 0.6;
      if (x >= it.x - tolerance && x <= it.x + w + tolerance && y <= it.y + tolerance && y >= it.y - it.size - tolerance) return it;
      continue;
    }
    const p = it.points;
    const reach = tolerance + it.width / 2;
    if (p.length === 2 && Math.hypot(x - p[0], y - p[1]) <= reach) return it;
    for (let j = 0; j + 3 < p.length; j += 2) {
      if (segDist(x, y, p[j], p[j + 1], p[j + 2], p[j + 3]) <= reach) return it;
    }
  }
  return null;
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
