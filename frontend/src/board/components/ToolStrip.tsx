// The canvas's own little toolbar, Excalidraw style: Select picks boxes up,
// Arrow draws an arrow from the box pressed to the box released on. It works
// the same in both views, which is what makes it the way to connect in
// bird's-eye, where boxes have no connection dot. Picking Arrow switches to
// Edit mode; one arrow is drawn per pick, then it is back to Select.
import { For, Show } from 'solid-js';
import type { Tool } from '../store';
import { useBoard } from './context';

const TOOLS: { tool: Tool; label: string; key: string; mark: () => any }[] = [
  {
    tool: 'select',
    label: 'Select',
    key: 'V',
    mark: () => (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M3 2 L3 13 L6 10 L8.5 14.5 L10.5 13.5 L8 9 L12.5 9 Z" fill="currentColor" />
      </svg>
    ),
  },
  {
    tool: 'arrow',
    label: 'Arrow',
    key: 'A',
    mark: () => (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M2.5 13.5 L12.5 3.5 M6.5 3.5 L12.5 3.5 L12.5 9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    ),
  },
];

export default function ToolStrip() {
  const s = useBoard();
  return (
    <div class="tool-strip-wrap">
      <div class="tool-strip" role="toolbar" aria-label="Tools">
        <For each={TOOLS}>
          {(t) => (
            <button
              class="tool-btn"
              classList={{ on: s.tool() === t.tool }}
              aria-pressed={s.tool() === t.tool}
              aria-label={t.label}
              title={`${t.label} (${t.key})`}
              onClick={() => s.setTool(t.tool)}
            >
              {t.mark()}
              <span class="tool-key">{t.key}</span>
            </button>
          )}
        </For>
      </div>
      <Show when={s.tool() === 'arrow'}>
        <p class="tool-hint">Press on a box and drag to another to connect them. Esc to cancel.</p>
      </Show>
    </div>
  );
}
