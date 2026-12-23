// Which boxes the levels view has expanded in place. View state, like the
// focus: never written to the board, cleared when another board opens.
//
// Kept across drilling in and out, so coming back to a level shows what was
// open there; closing a box leaves the boxes open inside it alone, so opening
// it again brings the same picture back.
//
// Each open box keeps where its content started when it was opened
// (render/expand.ts, contentOrigin): the frame's content corner stays there
// while its children are dragged, and closing and opening it again tightens it.
import { createMemo, createSignal } from 'solid-js';
import type { Point } from './render/geometry';

export function createOpenBoxes() {
  const [origins, setOrigins] = createSignal<ReadonlyMap<string, Point | null>>(new Map());
  const open = createMemo<ReadonlySet<string>>(() => new Set(origins().keys()));
  /** Opens `id` with its content starting at `origin`, or closes it. */
  const toggle = (id: string, origin: Point | null = null) =>
    setOrigins((cur) => {
      const next = new Map(cur);
      if (!next.delete(id)) next.set(id, origin);
      return next;
    });
  const pinned = createMemo<ReadonlyMap<string, Point>>(
    () => new Map([...origins()].flatMap(([id, o]) => (o ? [[id, o] as const] : []))),
  );
  const clear = () => setOrigins(new Map());
  return { open, origins: pinned, toggle, clear };
}
