// Where you are: Projects, the folders down to the one browsed, then the open
// board and the levels inside it.
import { For, Show } from 'solid-js';
import { folderPath } from '../library/tree';
import { pathTo } from '../model/hierarchy';
import { shownVersion } from '../model/versions';
import { useBoard } from './context';

export default function Breadcrumbs() {
  const s = useBoard();
  const path = () => pathTo(s.hierarchy(), s.focus());
  const places = () => folderPath(s.folders(), s.folder());
  // With no board open, the folder browsed is where you are.
  const here = (i: number) => !s.board() && i === places().length - 1;
  return (
    <nav class="crumbs" aria-label="Level">
      <button class="crumb-folder" classList={{ current: here(-1) }} onClick={() => void s.openFolder(null)}>Projects</button>
      <For each={places()}>
        {(f, i) => (
          <>
            <span class="crumb-sep">›</span>
            <button class="crumb-folder" classList={{ current: here(i()) }} title={f.name} onClick={() => void s.openFolder(f.id)}>
              {f.name}
            </button>
          </>
        )}
      </For>
      <Show when={s.board()}>
        <span class="crumb-sep">›</span>
        <Show
          when={s.view() === 'levels'}
          fallback={
            <>
              <button class="crumb" onClick={() => s.setView('levels')} title="Back to levels (Esc)">{s.board()?.name}</button>
              <span class="crumb-sep">›</span>
              {/* Kept short: the names before it are what a narrow header cuts. */}
              <span class="crumb current" title="Every level at once">Bird's-eye</span>
            </>
          }
        >
          <button class="crumb" classList={{ current: s.focus() === null }} title={s.board()?.name} onClick={() => s.focusTo(null)}>
            {s.board()?.name}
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
                  <Show when={shownVersion(el)}>{(v) => <span class="crumb-version">{v()}</span>}</Show>
                </button>
              </>
            )}
          </For>
        </Show>
      </Show>
    </nav>
  );
}
