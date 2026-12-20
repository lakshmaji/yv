// The catalog of prebuilt components. A provider is a data module; adding
// GCP or Azure is one file registered in `providers`.
import type { BoardElement, C4Level, Transform } from '../../types';
import { clampLevel } from '../model/hierarchy';
import { newId } from '../model/ids';
import { aws } from './aws';
import { generic } from './generic';
import type { CatalogEntry, Provider } from './types';

export const providers: readonly Provider[] = [generic, aws];

const byId = new Map(providers.flatMap((p) => p.entries.map((e) => [e.id, e] as const)));

export function getEntry(id: string | undefined): CatalogEntry | undefined {
  return id ? byId.get(id) : undefined;
}

export function allEntries(): CatalogEntry[] {
  return [...byId.values()];
}

/** Case-insensitive match on label, id, kind and description. */
export function searchEntries(query: string): CatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return allEntries();
  return allEntries().filter((e) =>
    [e.label, e.id, e.kind, e.description].some((s) => s.toLowerCase().includes(q)),
  );
}

export const DEFAULT_SIZE = { w: 200, h: 96 };

export interface PlaceOptions {
  parentId?: string;
  parentLevel: C4Level | null;
  x: number;
  y: number;
  takenElementIds: ReadonlySet<string>;
  takenTransformIds: ReadonlySet<string>;
  name?: string;
}

/** A new element for entry, with its default transforms given fresh ids. */
export function instantiate(entry: CatalogEntry, o: PlaceOptions): BoardElement {
  const taken = new Set(o.takenTransformIds);
  const transforms: Transform[] = entry.defaults.map((d) => {
    const id = newId(d.name ?? 'transform', taken);
    taken.add(id);
    return { id, ...structuredClone(d) };
  });
  const el: BoardElement = {
    id: newId(entry.label, o.takenElementIds),
    level: clampLevel(entry.level, o.parentLevel),
    catalogId: entry.id,
    name: o.name ?? entry.label,
    technology: entry.label,
    x: Math.round(o.x),
    y: Math.round(o.y),
    ...DEFAULT_SIZE,
  };
  if (o.parentId) el.parentId = o.parentId;
  if (transforms.length) el.transforms = transforms;
  return el;
}
