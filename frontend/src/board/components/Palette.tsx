// The components, grouped by provider (the user's own, AWS, Generic, and
// whichever come next) and then by category. Drag onto the canvas, or click to
// add in the middle of the view; either way it lands inside whatever level is
// open. The user's own group is always there, empty or not, so making one is
// never more than a click away.
import { createMemo, createSignal, For, Show } from 'solid-js';
import type { CustomComponent } from '../../types';
import { CUSTOM_PREFIX, customComponents } from '../catalog/custom';
import { paletteGroups, searchEntries, type PaletteGroup } from '../catalog/registry';
import ComponentEditor, { blankComponent } from './ComponentEditor';
import { useBoard } from './context';
import { CATALOG_MIME } from './BoardCanvas';
import Glyph from './Glyph';

// Module-level, so collapsing a provider survives switching boards and tabs.
const [collapsed, setCollapsed] = createSignal<ReadonlySet<string>>(new Set());

const EMPTY_CUSTOM: PaletteGroup = { provider: { id: 'custom', label: 'My components', entries: [] }, categories: [] };

export default function Palette() {
  const s = useBoard();
  const [query, setQuery] = createSignal('');
  // Local, not module-level: an editor must not outlive the palette it opened from.
  const [editing, setEditing] = createSignal<CustomComponent | null>(null);
  const groups = createMemo(() => {
    const gs = paletteGroups(searchEntries(query()));
    // Browsing always shows the user's group; a search shows it only on a hit.
    const keep = s.canEditComponents && !query().trim() && gs[0]?.provider.id !== 'custom';
    return keep ? [EMPTY_CUSTOM, ...gs] : gs;
  });
  const edit = (catalogId: string) => {
    const c = customComponents().find((x) => CUSTOM_PREFIX + x.id === catalogId);
    if (c) setEditing(c);
  };
  // A search opens every group that has a hit; collapsing is for browsing.
  const isOpen = (id: string) => query().trim() !== '' || !collapsed().has(id);
  const toggle = (id: string) =>
    setCollapsed((c) => {
      const next = new Set(c);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <section class="palette" aria-label="Components">
      <header class="panel-head"><span>Components</span></header>
      <Show when={s.view() === 'birdseye'}>
        <p class="muted small palette-note">Bird's-eye can only rearrange boxes. Switch to Levels to add components.</p>
      </Show>
      <input
        class="palette-search"
        type="search"
        placeholder="Search (alb, queue, redis…)"
        value={query()}
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      <div class="palette-groups">
        <Show when={groups().length} fallback={<p class="palette-empty muted small">Nothing matches “{query()}”.</p>}>
          <For each={groups()}>
            {(g) => (
              <section class="palette-provider-group" data-provider={g.provider.id}>
                <button
                  class="palette-provider"
                  aria-expanded={isOpen(g.provider.id)}
                  onClick={() => toggle(g.provider.id)}
                >
                  <span class="palette-caret">{isOpen(g.provider.id) ? '▾' : '▸'}</span>
                  {g.provider.label}
                  <span class="palette-count">{g.categories.reduce((n, c) => n + c.entries.length, 0)}</span>
                </button>
                <Show when={isOpen(g.provider.id)}>
                  <Show when={g.provider.id === 'custom' && s.canEditComponents}>
                    <button class="text-btn palette-new" onClick={() => setEditing(blankComponent())}>+ New component</button>
                  </Show>
                  <For each={g.categories}>
                    {(c) => (
                      <>
                        <h5 class="palette-category">{c.name}</h5>
                        <ul>
                          <For each={c.entries}>
                            {(e) => (
                              <li>
                                <button
                                  class="palette-item"
                                  data-kind={e.kind}
                                  draggable={true}
                                  title={e.description}
                                  disabled={!s.board() || s.view() === 'birdseye'}
                                  onDragStart={(ev) => {
                                    ev.dataTransfer?.setData(CATALOG_MIME, e.id);
                                    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copy';
                                  }}
                                  onClick={() => s.place(e.id)}
                                >
                                  <Glyph entry={e} fallback={e.badge} />
                                  <span class="palette-label">{e.label}</span>
                                </button>
                                <Show when={e.provider === 'custom' && s.canEditComponents}>
                                  <button class="icon-btn palette-edit" aria-label={`Edit ${e.label}`} title="Edit" onClick={() => edit(e.id)}>✎</button>
                                </Show>
                              </li>
                            )}
                          </For>
                        </ul>
                      </>
                    )}
                  </For>
                </Show>
              </section>
            )}
          </For>
        </Show>
      </div>
      <Show when={editing()} keyed>{(c) => <ComponentEditor initial={c} onClose={() => setEditing(null)} />}</Show>
    </section>
  );
}
