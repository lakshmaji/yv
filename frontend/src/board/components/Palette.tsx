// The prebuilt components, grouped by provider (AWS, Generic, and whichever
// come next) and then by category. Drag onto the canvas, or click to add in
// the middle of the view; either way it lands inside whatever level is open.
import { createMemo, createSignal, For, Show } from 'solid-js';
import { paletteGroups, searchEntries } from '../catalog/registry';
import { useBoard } from './context';
import { CATALOG_MIME } from './BoardCanvas';
import Glyph from './Glyph';

// Module-level, so collapsing a provider survives switching boards and tabs.
const [collapsed, setCollapsed] = createSignal<ReadonlySet<string>>(new Set());

export default function Palette() {
  const s = useBoard();
  const [query, setQuery] = createSignal('');
  const groups = createMemo(() => paletteGroups(searchEntries(query())));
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
                                  disabled={!s.board()}
                                  onDragStart={(ev) => {
                                    ev.dataTransfer?.setData(CATALOG_MIME, e.id);
                                    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copy';
                                  }}
                                  onClick={() => s.place(e.id)}
                                >
                                  <Glyph entry={e} fallback={e.badge} />
                                  <span class="palette-label">{e.label}</span>
                                </button>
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
    </section>
  );
}
