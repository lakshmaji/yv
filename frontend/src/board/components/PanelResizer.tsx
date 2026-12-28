// The handle on a panel's inner edge: drag it to resize, double-click to reset,
// or focus it and use the arrow keys.
import { onCleanup } from 'solid-js';
import type { BoardSide } from '../../types';
import { dragSize, keyMove, PANEL_SIZES, type PanelSizes } from './panelSizes';

interface Props {
  side: BoardSide;
  sizes: PanelSizes;
  label: string;
  /** The panel's size as drawn: a narrow window may have squeezed it below the stored one. */
  measure: () => number | undefined;
}

export default function PanelResizer(p: Props) {
  let end: (() => void) | null = null;
  onCleanup(() => end?.());
  const current = () => p.measure() || p.sizes.size(p.side);

  const press = (e: PointerEvent) => {
    if (e.button !== 0) return;
    // Unprevented, WebKit starts a text selection and cancels the pointer.
    e.preventDefault();
    end?.();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const start = current();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const move = (ev: PointerEvent) => p.sizes.set(p.side, dragSize(p.side, start, ev.clientX - x0, ev.clientY - y0));
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      end = null;
    };
    end = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  const key = (e: KeyboardEvent) => {
    const step = keyMove(p.side, e.key);
    if (!step) return;
    e.preventDefault();
    // The board's shortcuts listen on the document: an arrow here must not step the replay.
    e.stopPropagation();
    p.sizes.set(p.side, dragSize(p.side, current(), step[0], step[1]));
  };

  return (
    <div
      class="panel-resizer"
      data-side={p.side}
      role="separator"
      tabindex="0"
      aria-label={p.label}
      aria-orientation={p.side === 'bottom' ? 'horizontal' : 'vertical'}
      aria-valuenow={p.sizes.size(p.side)}
      aria-valuemin={PANEL_SIZES[p.side].min}
      aria-valuemax={PANEL_SIZES[p.side].max}
      title="Drag to resize; double-click to reset"
      onPointerDown={press}
      onDblClick={() => p.sizes.reset(p.side)}
      on:keydown={key}
    />
  );
}
