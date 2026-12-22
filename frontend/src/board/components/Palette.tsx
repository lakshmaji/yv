// The components, grouped by provider (the user's own, AWS, Generic, and
// whichever come next) and then by category. Drag onto the canvas, or click to
// add in the middle of the view; either way it lands inside whatever level is
// open. In bird's-eye a drop lands inside the frame under it (a click, on the
// top level). The user's own group is always there, empty or not, so making one is
// never more than a click away.
import { createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import type { CatalogEntry } from '../catalog/types';
import type { CustomComponent } from '../../types';
import { CUSTOM_PREFIX, customComponents } from '../catalog/custom';
import { paletteGroups, searchEntries, type PaletteGroup } from '../catalog/registry';
import ComponentEditor, { blankComponent } from './ComponentEditor';
import { useBoard } from './context';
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
  // ── drag to the canvas ──────────────────────────────────────────────
  // Pointer events, not HTML5 drag-and-drop: WebKit (the macOS and Linux app)
  // never starts a native drag from a button, so a draggable button did nothing
  // there. A press that does not move is still a click, which adds the
  // component in the middle of the view.
  const [ghost, setGhost] = createSignal<{ entry: CatalogEntry; x: number; y: number } | null>(null);
  let stop: (() => void) | null = null;
  let dragged = false;
  onCleanup(() => stop?.());
  const onPress = (e: PointerEvent, entry: CatalogEntry) => {
    if (e.button !== 0 || (e.currentTarget as HTMLButtonElement).disabled) return;
    // Unprevented, WebKit starts a text selection or a native drag and cancels the pointer.
    e.preventDefault();
    stop?.();
    dragged = false;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const move = (ev: PointerEvent) => {
      if (!dragged && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      dragged = true;
      setGhost({ entry, x: ev.clientX, y: ev.clientY });
    };
    const up = (ev: PointerEvent) => {
      end();
      if (dragged) s.placeAt(entry.id, ev);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      setGhost(null);
      stop = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    stop = end;
  };
  const onItemClick = (entry: CatalogEntry, e: MouseEvent) => {
    // The click that follows a drag released over the palette is not an add.
    // Enter or Space on a focused item is a click too, with no pointer (detail
    // 0): it always adds, even when the last drag left the flag set.
    const afterDrag = dragged && e.detail !== 0;
    dragged = false;
    if (!afterDrag) s.place(entry.id);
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
        <p class="muted small palette-note">Drop a component on a frame to put it inside, or on the board for the top level.</p>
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
                                  title={e.description}
                                  disabled={!s.board()}
                                  onPointerDown={(ev) => onPress(ev, e)}
                                  onClick={(ev) => onItemClick(e, ev)}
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
      <Show when={ghost()}>
        {(g) => (
          <Portal>
            <div class="palette-ghost" data-kind={g().entry.kind} style={{ left: `${g().x}px`, top: `${g().y}px` }} aria-hidden="true">
              <Glyph entry={g().entry} fallback={g().entry.badge} />
              <span class="palette-label">{g().entry.label}</span>
            </div>
          </Portal>
        )}
      </Show>
      <Show when={editing()} keyed>{(c) => <ComponentEditor initial={c} onClose={() => setEditing(null)} />}</Show>
    </section>
  );
}
