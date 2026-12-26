import { For, Show } from 'solid-js';
import { pathTo } from '../model/hierarchy';
import { useBoard } from './context';

export default function Breadcrumbs() {
  const s = useBoard();
  const path = () => pathTo(s.hierarchy(), s.focus());
  return (
    <Show
      when={s.view() === 'levels'}
      fallback={
        <nav class="crumbs" aria-label="Level">
          <button class="crumb" onClick={() => s.setView('levels')} title="Back to levels (Esc)">{s.board()?.name ?? 'Board'}</button>
          <span class="crumb-sep">›</span>
          <span class="crumb current">Bird's-eye · every level</span>
        </nav>
      }
    >
    <nav class="crumbs" aria-label="Level">
      <button class="crumb" classList={{ current: s.focus() === null }} title={s.board()?.name} onClick={() => s.focusTo(null)}>
        {s.board()?.name ?? 'Board'}
      </button>
      <For each={path()}>
        {(el, i) => (
          <>
            <span class="crumb-sep">›</span>
            <button
              class="crumb"
              classList={{ current: i() === path().length - 1 }}
              data-level={el.level}
              title={el.name}
              onClick={() => s.focusTo(el.id)}
            >
              {el.name}
            </button>
          </>
        )}
      </For>
    </nav>
    </Show>
  );
}
