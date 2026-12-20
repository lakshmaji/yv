// The Board tab. Loaded lazily the first time the tab is opened, so the
// command runner never pays for PGlite's WASM.
import { createResource, Match, onCleanup, Switch } from 'solid-js';
import { go } from '../../wails';
import { bootBoard } from '../bootstrap';
import BoardWorkspace from './BoardWorkspace';
import '../board.css';

export default function BoardView(p: { active: () => boolean }) {
  const [store] = createResource(() => bootBoard(go));
  onCleanup(() => store()?.dispose());
  return (
    <Switch>
      <Match when={store.error}>
        <div class="board-view board-boot-error" role="alert">
          The board database could not be opened: {String((store.error as Error)?.message ?? store.error)}
        </div>
      </Match>
      <Match when={store()}>{(s) => <BoardWorkspace store={s()} active={p.active} />}</Match>
      <Match when={store.loading}>
        <div class="board-view board-loading">Opening boards…</div>
      </Match>
    </Switch>
  );
}
