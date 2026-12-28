// The Board tab. Loaded lazily the first time the tab is opened, so the
// command runner never pays for PGlite's WASM.
import { createResource, Match, onCleanup, Switch } from 'solid-js';
import { appSettings, setAppSettings } from '../../store';
import { go } from '../../wails';
import { bootBoard } from '../bootstrap';
import BoardWorkspace from './BoardWorkspace';
import { requireOk, settingsPanels } from './panels';
// layout.css first: at equal specificity, board.css's controls win over it.
import '../layout.css';
import '../board.css';
import '../projects.css';
import '../versions.css';

export default function BoardView(p: { active: () => boolean }) {
  const [store] = createResource(() => bootBoard(go));
  onCleanup(() => store()?.dispose());
  // Folded panels are a preference, so they live in settings.json with the rest.
  const panels = settingsPanels(
    () => appSettings().boardCollapsed,
    (boardCollapsed) => setAppSettings({ ...appSettings(), boardCollapsed }),
    // Only the folded panels: a whole-settings write from here would replay
    // this webview's snapshot over the user's metrics choice.
    requireOk((sides) => go.SaveBoardCollapsed(sides)),
  );
  return (
    <Switch>
      <Match when={store.error}>
        <div class="board-view board-boot-error" role="alert">
          The board database could not be opened: {String((store.error as Error)?.message ?? store.error)}
        </div>
      </Match>
      <Match when={store()}>{(s) => <BoardWorkspace store={s()} active={p.active} panels={panels} />}</Match>
      <Match when={store.loading}>
        <div class="board-view board-loading">Opening boards…</div>
      </Match>
    </Switch>
  );
}
