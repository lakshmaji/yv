// The Board tab. Loaded lazily the first time the tab is opened, so the
// command runner never pays for PGlite's WASM.
import { createResource, Match, onCleanup, onMount, Show, Switch } from 'solid-js';
import { go } from '../../wails';
import { bootBoard } from '../bootstrap';
import type { BoardStore } from '../store';
import BoardCanvas from './BoardCanvas';
import BoardList from './BoardList';
import Breadcrumbs from './Breadcrumbs';
import { BoardContext } from './context';
import Inspector from './Inspector';
import Notice from './Notice';
import Palette from './Palette';
import ReplayDock from './ReplayDock';
import Toolbar from './Toolbar';
import '../board.css';

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/** Board keyboard shortcuts, active only while the Board tab is showing. */
export function boardKeydown(s: BoardStore, e: KeyboardEvent): boolean {
  if (isTyping(e.target)) return false;
  const mod = e.metaKey || e.ctrlKey;
  const hasTrace = !!s.trace();
  if (mod && e.key.toLowerCase() === 'z') {
    if (e.shiftKey) s.redo();
    else s.undo();
    return true;
  }
  if (mod && e.key.toLowerCase() === 'y') {
    s.redo();
    return true;
  }
  if (mod) return false;
  switch (e.key) {
    case ' ':
      if (!hasTrace) return false;
      s.replay({ type: 'toggle' });
      return true;
    case 'ArrowRight':
      if (!hasTrace) return false;
      s.replay({ type: 'stepForward' });
      return true;
    case 'ArrowLeft':
      if (!hasTrace) return false;
      s.replay({ type: 'stepBack' });
      return true;
    case 'Home':
      if (!hasTrace) return false;
      s.replay({ type: 'first' });
      return true;
    case 'End':
      if (!hasTrace) return false;
      s.replay({ type: 'last' });
      return true;
    case 'Escape':
      return s.up();
    case 'Delete':
    case 'Backspace': {
      const sel = s.selection();
      if (s.mode() !== 'edit' || !sel) return false;
      if (sel.kind === 'element') return s.edit({ type: 'deleteElement', id: sel.id });
      if (sel.kind === 'relation') return s.edit({ type: 'deleteRelation', id: sel.id });
      return false;
    }
  }
  return false;
}

export function BoardWorkspace(p: { store: BoardStore; active: () => boolean }) {
  const s = p.store;
  const onKey = (e: KeyboardEvent) => {
    if (p.active() && boardKeydown(s, e)) e.preventDefault();
  };
  onMount(() => document.addEventListener('keydown', onKey));
  onCleanup(() => document.removeEventListener('keydown', onKey));

  return (
    <BoardContext.Provider value={s}>
      <div class="board-view" classList={{ 'no-board': !s.board() }}>
        <div class="board-side">
          <BoardList />
          <Show when={s.board()}>
            <Palette />
          </Show>
        </div>
        <div class="board-center">
          <header class="board-header">
            <Show when={s.board()} fallback={<span class="board-title">yv board</span>}>
              <Breadcrumbs />
              <Toolbar />
            </Show>
          </header>
          <Notice />
          <Show
            when={s.board()}
            fallback={
              <div class="board-welcome">
                <h2>Design a system, then replay requests through it</h2>
                <p>
                  Start from the top: people and systems. Open any box to design what is inside it — containers,
                  components, code — and connect the pieces that talk. Then define a workflow and watch a request
                  travel through gateways, load balancers, pods, caches, queues and identity providers, one packet
                  at a time.
                </p>
                <button class="primary-btn" onClick={() => void s.createSample()}>Open the AWS sample</button>
              </div>
            }
          >
            <BoardCanvas />
            <ReplayDock />
          </Show>
        </div>
        <Show when={s.board()}>
          <Inspector />
        </Show>
      </div>
    </BoardContext.Provider>
  );
}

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
