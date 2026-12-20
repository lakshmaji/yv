// The prebuilt components. Drag onto the canvas, or click to add in the
// middle of the view; either way it lands inside whatever level is open.
import { createMemo, createSignal, For, Show } from 'solid-js';
import { providers, searchEntries } from '../catalog/registry';
import { useBoard } from './context';
import { CATALOG_MIME } from './BoardCanvas';

export default function Palette() {
  const s = useBoard();
  const [query, setQuery] = createSignal('');
  const matches = createMemo(() => new Set(searchEntries(query()).map((e) => e.id)));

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
        <For each={providers}>
          {(p) => (
            <Show when={p.entries.some((e) => matches().has(e.id))}>
              <h4 class="palette-provider">{p.label}</h4>
              <ul>
                <For each={p.entries.filter((e) => matches().has(e.id))}>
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
                        <span class="node-badge">{e.badge}</span>
                        <span class="palette-label">{e.label}</span>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          )}
        </For>
      </div>
    </section>
  );
}
