import { onCleanup } from 'solid-js';
import { topDialog } from './dialogs';

const CONTROLS = 'input, textarea, select, button';

/** What had the focus when each of these dialogs opened. */
const cameFrom = new WeakMap<Element, HTMLElement | null>();

/**
 * A ref for a dialog's control: it has the focus while the dialog is on top,
 * and what had it gets it back after. For a dialog opened over whatever was in
 * use, by the menu or on its own, where typing would otherwise go on into it.
 * The ref's end is taken for the dialog's, so a dialog that swaps its controls
 * puts it on a part that stays, with `data-first-focus` on the one to start on.
 */
export function takeFocus(el: HTMLElement): void {
  const back = document.activeElement as HTMLElement | null;
  cameFrom.set(el, back);
  // Under another dialog or the search, what is on top keeps the keys.
  queueMicrotask(() => {
    const first = el.querySelector<HTMLElement>('[data-first-focus]') ?? el;
    cameFrom.set(first, back);
    if (topDialog()?.contains(first)) first.focus();
  });
  onCleanup(() => {
    const next = topDialog(el);
    if (next?.contains(document.activeElement)) return;
    // What had the focus may have been in one of these, closed since.
    let to = back;
    while (to && !to.isConnected) to = cameFrom.get(to) ?? null;
    // Never to a field behind a dialog that is still open. Nothing having had
    // the focus is no field: that dialog's keys work as they are.
    if (next && to && to !== document.body && !next.contains(to)) to = next.querySelector<HTMLElement>(CONTROLS);
    to?.focus();
  });
}
