// Keeps a dialog with unsaved changes open on Escape or a click outside it, and
// asks instead. Its Cancel button closes without asking: it says what it does.
import { createEffect, createSignal, onCleanup } from 'solid-js';

const escapeGuards = new Set<() => boolean>();

/** Whether Escape may close the open dialogs; one with unsaved changes asks. */
export function escapeCloses(): boolean {
  let closes = true;
  for (const guard of escapeGuards) closes = guard() && closes;
  return closes;
}

export function createDiscardGuard(open: () => boolean, changed: () => boolean) {
  const [asking, setAsking] = createSignal(false);
  let returnTo: HTMLElement | null = null;
  createEffect(() => {
    if (!open()) setAsking(false);
  });

  /** True when nothing would be lost; otherwise asks. */
  const mayClose = () => {
    if (!open() || !changed()) return true;
    if (!asking()) returnTo = document.activeElement as HTMLElement | null;
    setAsking(true);
    return false;
  };
  const keepEditing = () => {
    setAsking(false);
    returnTo?.focus();
  };
  // Escape while asking goes back to the form.
  const onEscape = () => {
    if (!asking()) return mayClose();
    keepEditing();
    return false;
  };
  escapeGuards.add(onEscape);
  onCleanup(() => escapeGuards.delete(onEscape));

  return { asking, mayClose, keepEditing };
}

export type DiscardGuard = ReturnType<typeof createDiscardGuard>;
