// A design: what the user drew, kept as structure — strokes and text — so it
// can be reopened and changed, not as a flat picture. Rendered to SVG on
// demand (svg.ts); stored as jsonb in PGlite (db/repo.ts).
//
// Coordinates are in a fixed SIZE × SIZE square, whatever size the editor is
// drawn at, so a design looks the same on every screen and every machine.
//
// A design is read back from a snapshot file, so it is sanitised on the way
// in (sanitizeDoc) rather than trusted: every number is clamped, every colour
// checked, every list bounded. Rendering escapes text as well; the result is
// only ever shown through <img>, where it cannot run anything anyway.

export const SIZE = 128;
export const MAX_ITEMS = 400;
export const MAX_POINTS = 2000;
export const MAX_TEXT = 64;
export const MAX_NAME = 64;

export const DOC_VERSION = 1;

export interface DesignStroke {
  kind: 'stroke';
  id: string;
  /** Flat x,y pairs in design units. */
  points: number[];
  color: string;
  width: number;
}

export interface DesignText {
  kind: 'text';
  id: string;
  /** The left end of the baseline, in design units. */
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  bold?: boolean;
}

export type DesignItem = DesignStroke | DesignText;

export interface DesignDoc {
  v: typeof DOC_VERSION;
  /** Empty means transparent. */
  background?: string;
  items: DesignItem[];
}

export interface Design {
  id: string;
  name: string;
  doc: DesignDoc;
  updatedAt?: string;
}

export const emptyDoc = (): DesignDoc => ({ v: DOC_VERSION, items: [] });

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const ID = /^[A-Za-z0-9_-]{1,32}$/;

export const isColor = (c: unknown): c is string => typeof c === 'string' && HEX.test(c);

const num = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : dflt;
  return Math.min(hi, Math.max(lo, n));
};
/** Two decimals is far finer than a pixel at any size an icon is drawn. */
const round = (n: number) => Math.round(n * 100) / 100;

function sanitizeItem(raw: unknown, i: number): DesignItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : `i${i}`;
  const color = isColor(r.color) ? r.color : '#000000';
  if (r.kind === 'stroke') {
    if (!Array.isArray(r.points)) return null;
    const pts = r.points.slice(0, MAX_POINTS * 2);
    if (pts.length % 2) pts.pop();
    const points = pts.map((p) => round(num(p, -SIZE, 2 * SIZE, 0)));
    if (points.length < 2) return null;
    return { kind: 'stroke', id, points, color, width: round(num(r.width, 0.5, 48, 4)) };
  }
  if (r.kind === 'text') {
    const text = typeof r.text === 'string' ? r.text.slice(0, MAX_TEXT) : '';
    if (!text.trim()) return null;
    const t: DesignText = {
      kind: 'text', id, text, color,
      x: round(num(r.x, -SIZE, 2 * SIZE, 0)),
      y: round(num(r.y, -SIZE, 2 * SIZE, 0)),
      size: round(num(r.size, 4, 128, 24)),
    };
    if (r.bold === true) t.bold = true;
    return t;
  }
  return null;
}

/** A well-formed document from whatever was stored; never throws. */
export function sanitizeDoc(raw: unknown): DesignDoc {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const items = (Array.isArray(r.items) ? r.items.slice(0, MAX_ITEMS) : [])
    .map(sanitizeItem)
    .filter((x): x is DesignItem => x !== null);
  // Ids must be unique: selection and erasing go by id.
  const seen = new Set<string>();
  for (const [i, it] of items.entries()) {
    if (seen.has(it.id)) it.id = `${it.id}-${i}`;
    seen.add(it.id);
  }
  const doc: DesignDoc = { v: DOC_VERSION, items };
  if (isColor(r.background)) doc.background = r.background;
  return doc;
}

export function cleanName(name: string): string {
  return name.trim().slice(0, MAX_NAME) || 'Untitled design';
}
