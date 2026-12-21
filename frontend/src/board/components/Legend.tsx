// The key to the arrow colours, in a corner of the canvas. Only drawn when
// the board colours by protocol and has something to explain.
import { createMemo, For, Show } from 'solid-js';
import { legend } from '../render/colors';
import { useBoard } from './context';

export default function Legend() {
  const s = useBoard();
  const rows = createMemo(() => {
    const b = s.board();
    return b ? legend(b.relations, b.edgeColors) : [];
  });
  return (
    <Show when={rows().length}>
      <div class="board-legend" role="list" aria-label="Arrow colours">
        <For each={rows()}>
          {(r) => (
            <div class="legend-row" role="listitem" title={r.protocols.join(', ')}>
              {/* Colours come from a fixed palette, never from the board file. */}
              <span class="legend-swatch" style={{ background: r.color }} />
              <span class="legend-label">{r.label}</span>
              <Show when={r.protocols.length > 1 || r.protocols[0] !== r.label}>
                <span class="legend-protocols">{r.protocols.join(' · ')}</span>
              </Show>
            </div>
          )}
        </For>
      </div>
    </Show>
  );
}
