// Find a component: every box of the open board, on every level. Picking one
// takes the view to it (store.goTo).
//
// ↑ / ↓ move · ↵ go to the box · Esc close
import { createEffect, createMemo, createSignal, For, on, onMount, Show } from 'solid-js';
import { createListCursor } from '../../lib/listCursor';
import { getEntry } from '../catalog/registry';
import { findElements } from '../model/find';
import { useBoard } from './context';
import Glyph from './Glyph';

export default function FindBox(p: { onClose: () => void }) {
  const s = useBoard();
  const [query, setQuery] = createSignal('');
  let input: HTMLInputElement | undefined;
  let results: HTMLDivElement | undefined;
  const hits = createMemo(() => findElements(s.hierarchy(), query(), (el) => getEntry(el.catalogId)?.label));
  const list = createListCursor(() => hits().length, () => results);
  createEffect(on(query, list.reset));
  onMount(() => input?.focus());

  const choose = (index: number) => {
    const hit = hits()[index];
    if (!hit) return;
    p.onClose();
    s.goTo(hit.el.id);
  };

  const onKey = (e: KeyboardEvent) => {
    // An Enter that commits an input method's composition is not a choice.
    if (e.isComposing || list.key(e)) return;
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    if (e.key === 'Escape') p.onClose();
    else choose(list.cursor());
  };

  return (
    <div class="modal-overlay find-overlay" onMouseMove={list.track} onClick={(e) => e.target === e.currentTarget && p.onClose()}>
      <div class="find-panel" role="dialog" aria-label="Find a component">
        <div class="spotlight-search">
          <span class="spotlight-icon">⌕</span>
          <input
            ref={input}
            class="find-input"
            type="text"
            role="combobox"
            aria-label="Find a component"
            aria-expanded="true"
            aria-controls="find-results"
            aria-activedescendant={hits().length ? `find-${list.cursor()}` : undefined}
            placeholder="Find a component by name, type or description"
            autocomplete="off"
            spellcheck={false}
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={onKey}
          />
          <Show when={query()}>
            <span class="spotlight-count">{hits().length}</span>
          </Show>
        </div>
        <div class="spotlight-results" id="find-results" role="listbox" ref={results}>
          <For each={hits()}>
            {(hit, i) => {
              const entry = getEntry(hit.el.catalogId);
              return (
                <div
                  id={`find-${i()}`}
                  class="spotlight-row"
                  classList={{ selected: i() === list.cursor() }}
                  role="option"
                  aria-selected={i() === list.cursor()}
                  data-index={i()}
                  onMouseMove={(e) => list.point(e, i())}
                  onClick={() => choose(i())}
                >
                  <Glyph entry={entry} fallback={hit.el.level.slice(0, 3).toUpperCase()} />
                  <div class="spotlight-row-main">
                    <span class="spotlight-row-label">{hit.el.name}</span>
                    <span class="spotlight-row-cmd">{hit.el.technology ?? entry?.label ?? hit.el.level}</span>
                  </div>
                  <Show when={hit.path.length}>
                    <span class="find-path" title={hit.path.join(' › ')}>{hit.path.join(' › ')}</span>
                  </Show>
                </div>
              );
            }}
          </For>
          <Show when={!hits().length}>
            <div class="spotlight-empty">{query() ? `No component matches “${query()}”` : 'This board has no components yet'}</div>
          </Show>
        </div>
        <div class="spotlight-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> go to it</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
