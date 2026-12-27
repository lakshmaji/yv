import { onCleanup } from 'solid-js';

/**
 * A ref for a dialog's control: it has the focus while the dialog is open, and
 * what had it gets it back after. For a dialog opened over whatever was in use,
 * by the menu or on its own, where typing would otherwise go on into it.
 */
export function takeFocus(el: HTMLElement): void {
  const back = document.activeElement as HTMLElement | null;
  queueMicrotask(() => el.focus());
  onCleanup(() => back?.focus());
}
