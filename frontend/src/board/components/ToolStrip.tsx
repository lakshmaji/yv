// The canvas's own little toolbar, shown in Edit mode. It holds one tool,
// Line: a press on a box draws a connection to the box released on (its
// heads, colour and shape are the arrow panel's). Selecting needs no button:
// it is what a press does whenever Line is not held. Line works the same in
// both views, which is what makes it the way to connect in bird's-eye, where
// boxes have no connection dot. One line per pick, then it is put down; a
// second click on the button, Esc or V puts it down too.
import { Show } from 'solid-js';
import { useBoard } from './context';

export default function ToolStrip() {
  const s = useBoard();
  const on = () => s.tool() === 'line';
  return (
    <div class="tool-strip-wrap">
      <div class="tool-strip" role="toolbar" aria-label="Tools">
        <button
          class="tool-btn"
          classList={{ on: on() }}
          aria-pressed={on()}
          aria-label="Line"
          title="Line (L): drag from one box to another"
          onClick={() => s.setTool(on() ? 'select' : 'line')}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 13 L13 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
          <span class="tool-key">L</span>
        </button>
      </div>
      <Show when={on()}>
        <p class="tool-hint">Press on a box and drag to another to connect them. Esc to cancel.</p>
      </Show>
    </div>
  );
}
