// The highlighted row of a searched list: ↑ and ↓ move it, and the pointer
// does only once it has moved, since a list scrolled under a resting pointer
// reports a move too. The row is kept scrolled into view.
import { createEffect, createSignal } from 'solid-js';

const place = (e: MouseEvent) => `${e.clientX},${e.clientY}`;

export function createListCursor(count: () => number, list: () => Element | undefined) {
  const [cursor, setCursor] = createSignal(0);
  let pointer: string | undefined;

  createEffect(() => {
    list()?.querySelector(`[data-index="${cursor()}"]`)?.scrollIntoView?.({ block: 'nearest' });
  });

  return {
    cursor,
    reset: () => setCursor(0),
    /** Moves on ↑ or ↓, wrapping, and says whether the key was one of them. */
    key(e: KeyboardEvent): boolean {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
      e.preventDefault();
      const n = count();
      if (n) setCursor((cursor() + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
      return true;
    },
    /** For the whole overlay's pointer moves: where the pointer is now. */
    track(e: MouseEvent) {
      pointer = place(e);
    },
    /** For a row's pointer moves: picks it if the pointer has moved. */
    point(e: MouseEvent, index: number) {
      if (pointer !== undefined && place(e) !== pointer) setCursor(index);
    },
  };
}
