import { For } from 'solid-js';
import { pathTo } from '../model/hierarchy';
import { useBoard } from './context';

export default function Breadcrumbs() {
  const s = useBoard();
  const path = () => pathTo(s.hierarchy(), s.focus());
  return (
    <nav class="crumbs" aria-label="Level">
      <button class="crumb" classList={{ current: s.focus() === null }} onClick={() => s.focusTo(null)}>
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
              onClick={() => s.focusTo(el.id)}
            >
              {el.name}
            </button>
          </>
        )}
      </For>
    </nav>
  );
}
