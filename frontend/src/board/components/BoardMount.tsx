// Boots the board on a host and shows it. The desktop (BoardView) and the web
// build each bring their own host and panel settings.
import { createResource, Match, onCleanup, Switch } from 'solid-js';
import { bootBoard } from '../bootstrap';
import type { BoardHost } from '../ports';
import BoardWorkspace from './BoardWorkspace';
import type { PanelControl } from './panels';
// layout.css first: at equal specificity, board.css's controls win over it.
import '../layout.css';
import '../board.css';
import '../projects.css';
import '../versions.css';

export default function BoardMount(p: { host: BoardHost; panels: PanelControl; active: () => boolean }) {
  const [store] = createResource(() => bootBoard(p.host));
  // Reading a failed resource throws, which would stop the unmount half way.
  onCleanup(() => {
    if (!store.error) store()?.dispose();
  });
  return (
    <Switch>
      <Match when={store.error}>
        <div class="board-view board-boot-error" role="alert">
          The board database could not be opened: {String((store.error as Error)?.message ?? store.error)}
        </div>
      </Match>
      <Match when={store()}>{(s) => <BoardWorkspace store={s()} active={p.active} panels={p.panels} />}</Match>
      <Match when={store.loading}>
        <div class="board-view board-loading">Opening boards…</div>
      </Match>
    </Switch>
  );
}
