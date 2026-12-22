// Which boxes the levels view has expanded in place. View state, like the
// focus: never written to the board, cleared when another board opens.
//
// Kept across drilling in and out, so coming back to a level shows what was
// open there; closing a box leaves the boxes open inside it alone, so opening
// it again brings the same picture back.
import { createSignal } from 'solid-js';

export function createOpenBoxes() {
  const [open, setOpen] = createSignal<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const clear = () => setOpen(new Set<string>());
  return { open, toggle, clear };
}
