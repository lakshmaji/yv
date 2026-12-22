// The catalog of prebuilt components. A provider is a data module; adding
// GCP or Azure is one file registered in `providers`.
import type { BoardElement, C4Level, Transform } from '../../types';
import { clampLevel } from '../model/hierarchy';
import { newId } from '../model/ids';
import { aws } from './aws';
import { customEntries, customEntry, customProvider } from './custom';
import { generic } from './generic';
import { kubernetes } from './kubernetes';
import { tech } from './tech';
import { bundledIcon, type IconRef } from './icons';
import type { CatalogEntry, Provider } from './types';

// AWS first: it is what most boards are built from, so it opens above the fold.
export const providers: readonly Provider[] = [aws, kubernetes, generic, tech];

const byId = new Map(providers.flatMap((p) => p.entries.map((e) => [e.id, e] as const)));

/** A built-in entry, or one of the user's; reactive to the user's list. */
export function getEntry(id: string | undefined): CatalogEntry | undefined {
  return id ? byId.get(id) ?? customEntry(id) : undefined;
}

export function allEntries(): CatalogEntry[] {
  return [...byId.values(), ...customEntries()];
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

/** The icon to draw for an entry, if it has one. */
export function entryIcon(entry: CatalogEntry | undefined): IconRef | undefined {
  return bundledIcon(entry?.id) ?? (entry?.iconUrl ? { url: entry.iconUrl, plate: false } : undefined);
}

export interface PaletteGroup {
  provider: Provider;
  categories: { name: string; entries: CatalogEntry[] }[];
}

/**
 * Entries grouped by provider, then category, in catalog order — the user's
 * own first, then the built-ins. Providers and categories with no matching
 * entry are left out, so a search shows only where its hits live.
 */
export function paletteGroups(entries: readonly CatalogEntry[]): PaletteGroup[] {
  const wanted = new Set(entries.map((e) => e.id));
  const out: PaletteGroup[] = [];
  for (const provider of [customProvider(), ...providers]) {
    const cats = new Map<string, CatalogEntry[]>();
    for (const e of provider.entries) {
      if (!wanted.has(e.id)) continue;
      const list = cats.get(e.category) ?? [];
      list.push(e);
      cats.set(e.category, list);
    }
    if (cats.size) out.push({ provider, categories: [...cats].map(([name, list]) => ({ name, entries: list })) });
  }
  return out;
}
