// The board's panels around one store. Takes the store as a prop, so tests
// mount it with a store of their own and no Go behind it.
import { onCleanup, onMount, Show } from 'solid-js';
import type { BoardStore } from '../store';
import BoardCanvas from './BoardCanvas';
import BoardList from './BoardList';
import Breadcrumbs from './Breadcrumbs';
import { BoardContext } from './context';
import Inspector from './Inspector';
import { boardKeydown } from './keyboard';
import Notice from './Notice';
import Palette from './Palette';
import DesignsPanel from './DesignsPanel';
import ReplayDock from './ReplayDock';
import Toolbar from './Toolbar';

export default function BoardWorkspace(p: { store: BoardStore; active: () => boolean }) {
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
            <DesignsPanel />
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
                <p>Pick a board on the left, create one, or open the AWS sample to see a checkout request replayed.</p>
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
