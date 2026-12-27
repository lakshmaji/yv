// The key to the arrow colours, in a corner of the canvas. Only drawn when
// the board colours by protocol and has something to explain. It is kept
// small and can be folded: on a big board every pixel of canvas counts.
import { createMemo, createSignal, For, Show } from 'solid-js';
import { legend } from '../render/colors';
import { useBoard } from './context';

/** What the legend takes of the canvas's bottom-left corner, for Fit to keep clear. */
export function legendCorner(canvas: Element): { w: number; h: number } {
  const legend = canvas.querySelector('.board-legend')?.getBoundingClientRect();
  if (!legend) return { w: 0, h: 0 };
  const box = canvas.getBoundingClientRect();
  return { w: legend.right - box.left, h: box.bottom - legend.top };
}

export default function Legend() {
  const s = useBoard();
  const [open, setOpen] = createSignal(true);
  const rows = createMemo(() => {
    const b = s.board();
    return b ? legend(b.relations, b.edgeColors) : [];
  });
  const families = () => rows().filter((r) => !r.other);
  const others = () => rows().filter((r) => r.other);
  return (
    <Show when={rows().length}>
      <div class="board-legend">
        <button class="legend-toggle" aria-expanded={open()} onClick={() => setOpen(!open())} title="What the arrow colours mean">
          Arrow colours {open() ? '▾' : '▸'}
        </button>
        <Show when={open()}>
          <div role="list" aria-label="Arrow colours">
            {/* Colours come from a fixed palette, never from the board file. */}
            <For each={families()}>
              {(r) => (
                <div class="legend-row" role="listitem" title={r.protocols.join(', ')}>
                  <span class="legend-swatch" style={{ background: r.color }} />
                  <span class="legend-label">{r.label}</span>
                </div>
              )}
            </For>
            <Show when={others().length}>
              <div class="legend-row" role="listitem" title={others().map((r) => r.label).join(', ')}>
                <span class="legend-swatches">
                  <For each={others()}>{(r) => <span class="legend-dot" style={{ background: r.color }} title={r.label} />}</For>
                </span>
                <span class="legend-label">Other</span>
              </div>
            </Show>
          </div>
        </Show>
      </div>
    </Show>
  );
}
