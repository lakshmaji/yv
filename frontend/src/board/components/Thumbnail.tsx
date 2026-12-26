// A small picture of a board for a card. Plain SVG: it is only looked at.
import { createMemo, For, Show } from 'solid-js';
import type { Board } from '../../types';
import { thumbnail } from '../render/thumbnail';

export default function Thumbnail(p: { board: Board | null }) {
  const drawing = createMemo(() => (p.board ? thumbnail(p.board) : null));
  return (
    // Nothing while the board is being read: "Empty" only once it is known to be.
    <Show when={p.board}>
      <Show when={drawing()} fallback={<span class="thumb-empty">Empty</span>}>
        {(t) => (
          <svg class="thumb" viewBox={t().viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <For each={t().lines}>
              {(l) => <polyline points={l.points} style={l.color ? { stroke: l.color } : {}} />}
            </For>
            <For each={t().boxes}>
              {(b) => (
                <rect
                  x={b.rect.x} y={b.rect.y} width={b.rect.w} height={b.rect.h} rx="8" data-kind={b.kind}
                  style={{ ...(b.colors?.fill && { fill: b.colors.fill }), ...(b.colors?.stroke && { stroke: b.colors.stroke }) }}
                />
              )}
            </For>
          </svg>
        )}
      </Show>
    </Show>
  );
}
