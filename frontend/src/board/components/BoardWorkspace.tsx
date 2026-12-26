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
import { localPanels, type PanelControl } from './panels';
import PanelResizer from './PanelResizer';
import { createPanelSizes } from './panelSizes';
import type { BoardSide } from '../../types';
import DesignsPanel from './DesignsPanel';
import ReplayDock from './ReplayDock';
import Toolbar from './Toolbar';

const SIDE_LABEL: Record<BoardSide, string> = { left: 'boards and components', right: 'inspector', bottom: 'replay panel' };
// A window outline with the panel's side filled in: solid when shown.
const SIDE_FILL: Record<BoardSide, { x: number; y: number; w: number; h: number }> = {
  left: { x: 2, y: 2, w: 5, h: 12 },
  right: { x: 9, y: 2, w: 5, h: 12 },
  bottom: { x: 2, y: 9, w: 12, h: 5 },
};

function SideIcon(p: { side: BoardSide }) {
  const f = SIDE_FILL[p.side];
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="none" stroke="currentColor" />
      <rect x={f.x} y={f.y} width={f.w} height={f.h} rx="1" fill="currentColor" class="side-fill" />
    </svg>
  );
}

function PanelToggle(p: { panels: PanelControl; side: BoardSide }) {
  const hidden = () => p.panels.collapsed(p.side);
  return (
    <button
      class="icon-btn panel-toggle"
      classList={{ off: hidden() }}
      aria-pressed={!hidden()}
      aria-label={`${hidden() ? 'Show' : 'Hide'} the ${SIDE_LABEL[p.side]}`}
      title={`${hidden() ? 'Show' : 'Hide'} the ${SIDE_LABEL[p.side]}`}
      onClick={() => p.panels.toggle(p.side)}
    >
      <SideIcon side={p.side} />
    </button>
  );
}

export default function BoardWorkspace(p: { store: BoardStore; active: () => boolean; panels?: PanelControl }) {
  const s = p.store;
  const panels = p.panels ?? localPanels();
  const sizes = createPanelSizes();
  let view: HTMLDivElement | undefined;
  const drawnWidth = (panel: string) => () => view?.querySelector(panel)?.getBoundingClientRect().width;
  // With no board open the list of boards is the only way in, so it stays.
  const hideLeft = () => !!s.board() && panels.collapsed('left');
  const onKey = (e: KeyboardEvent) => {
    if (p.active() && boardKeydown(s, e)) e.preventDefault();
  };
  onMount(() => document.addEventListener('keydown', onKey));
  onCleanup(() => document.removeEventListener('keydown', onKey));

  return (
    <BoardContext.Provider value={s}>
      <div
        ref={view}
        class="board-view"
        classList={{ 'no-board': !s.board(), 'collapse-left': hideLeft(), 'collapse-right': panels.collapsed('right') }}
        style={{
          '--board-left-size': `${sizes.size('left')}px`,
          '--board-right-size': `${sizes.size('right')}px`,
          '--board-dock-size': `${sizes.size('bottom')}px`,
        }}
      >
        <header class="board-header">
          <Show when={s.board()} fallback={<span class="board-title">yv board</span>}>
            <div class="header-trail">
              <PanelToggle panels={panels} side="left" />
              <Breadcrumbs />
            </div>
            <span class="panel-toggles">
              <PanelToggle panels={panels} side="bottom" />
              <PanelToggle panels={panels} side="right" />
            </span>
            <Toolbar />
          </Show>
        </header>
        <div class="board-side" hidden={hideLeft()}>
          <BoardList />
          <Show when={s.board()}>
            <Palette />
            <DesignsPanel />
          </Show>
        </div>
        <div class="board-center">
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
            <BoardCanvas active={p.active} />
            <Show when={!panels.collapsed('bottom')}>
              <ReplayDock sizes={sizes} />
            </Show>
          </Show>
        </div>
        {/* Hidden, not unmounted, when folded: a JSON field's unsaved draft lives in the inspector. */}
        <Show when={s.board()}>
          <Inspector hidden={panels.collapsed('right')} />
        </Show>
        <Show when={!hideLeft()}>
          <PanelResizer side="left" sizes={sizes} label="Resize the boards and components" measure={drawnWidth('.board-side')} />
        </Show>
        <Show when={s.board() && !panels.collapsed('right')}>
          <PanelResizer side="right" sizes={sizes} label="Resize the inspector" measure={drawnWidth('.inspector')} />
        </Show>
      </div>
    </BoardContext.Provider>
  );
}
