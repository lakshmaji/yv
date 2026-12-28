// The user's own components: the "My components" provider. Go stores them
// (see internal/board/components.go); this module holds the list the app
// last loaded and turns each into a CatalogEntry, so the palette, placement,
// boxes, inspector and simulator treat them exactly like a built-in.
//
// A board names one only by catalogId `custom.<id>`. Everything that makes
// it behave — its default transforms — is copied onto the element when it is
// placed, so a board still works where the component does not exist (another
// machine, or after it was deleted): the box just loses its icon.
import { createSignal } from 'solid-js';
import { firstChars } from '../../lib/firstChars';
import type { CustomComponent } from '../../types';
import type { CatalogEntry, ComponentKind, Provider } from './types';

export const CUSTOM_PREFIX = 'custom.';
export const CUSTOM_CATEGORY = 'Components';

const [components, setComponents] = createSignal<readonly CustomComponent[]>([]);
/** Each design's picture by design id, for components that use one. */
let designIcons: ReadonlyMap<string, string> = new Map();
const [entries, setEntries] = createSignal<readonly CatalogEntry[]>([]);
const [byId, setById] = createSignal<ReadonlyMap<string, CatalogEntry>>(new Map());

/** Up to three capitals from the name, for a component with no badge. */
export function defaultBadge(label: string): string {
  const words = label.trim().split(/[\s._-]+/).filter(Boolean);
  const b = words.length > 1 ? words.map((w) => firstChars(w, 1)).join('') : (words[0] ?? '');
  return firstChars(b, 3).toUpperCase() || '?';
}

/** An id from a name: a-z 0-9 -, at most 48, not one already taken. */
export function slugFor(label: string, taken: ReadonlySet<string>): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 44)
      .replace(/-+$/, '') || 'component';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/**
 * A component's picture: its design's, drawn now, when it names one — so
 * redrawing a design changes every box that uses it — else its upload.
 */
function pictureOf(c: CustomComponent): string | undefined {
  if (c.design) return designIcons.get(c.design);
  return c.iconUrl || undefined;
}

export function toEntry(c: CustomComponent): CatalogEntry {
  return {
    id: CUSTOM_PREFIX + c.id,
    provider: 'custom',
    label: c.label,
    badge: c.badge || defaultBadge(c.label),
    category: c.category?.trim() || CUSTOM_CATEGORY,
    kind: c.kind as ComponentKind,
    level: c.level,
    description: c.description ?? '',
    protocols: c.protocols ?? [],
    latencyMs: c.latencyMs ?? 0,
    holds: c.holds || undefined,
    defaults: (c.defaults ?? []).map(({ id: _id, ...rest }) => rest),
    iconUrl: pictureOf(c),
  };
}

function rebuild(list: readonly CustomComponent[]) {
  const es = list.map(toEntry);
  setComponents(list);
  setEntries(es);
  setById(new Map(es.map((e) => [e.id, e] as const)));
}

/** Replaces the loaded list; every reader of the catalog updates. */
export function setCustomComponents(list: readonly CustomComponent[]) {
  rebuild(list);
}

/** Replaces the design pictures (design id → URL); components using them redraw. */
export function setDesignIcons(icons: ReadonlyMap<string, string>) {
  designIcons = icons;
  rebuild(components());
}

export const customComponents = components;
export const customEntries = entries;

export function customEntry(catalogId: string): CatalogEntry | undefined {
  return byId().get(catalogId);
}

export function customProvider(): Provider {
  return { id: 'custom', label: 'My components', entries: [...entries()] };
}

export function isCustomId(catalogId: string | undefined): boolean {
  return !!catalogId?.startsWith(CUSTOM_PREFIX);
}

/**
 * The user's components a board uses, by catalog id, with the name to show
 * for each — the component's if it still exists, else the first box's.
 */
export function customUsedBy(elements: readonly { catalogId?: string; name: string }[]): { id: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const e of elements) {
    if (e.catalogId && isCustomId(e.catalogId) && !seen.has(e.catalogId)) {
      seen.set(e.catalogId, customEntry(e.catalogId)?.label ?? e.name);
    }
  }
  return [...seen].map(([id, label]) => ({ id, label }));
}

/** Simulated latency per custom catalog id, for the worker, which has no list of its own. */
export function customLatencies(): Record<string, number> {
  return Object.fromEntries(entries().map((e) => [e.id, e.latencyMs]));
}
