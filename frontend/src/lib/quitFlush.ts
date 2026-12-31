/**
 * Saves that must land before the app closes: what only the webview holds, such
 * as board edits waiting to be written. Go holds the quit until they have run
 * (app_quit.go).
 */
interface Saver {
  save: () => Promise<void>;
  /** Whether it still holds something not saved. */
  unsaved: () => boolean;
}
const savers = new Set<Saver>();

export function saveBeforeQuit(save: () => Promise<void>, unsaved: () => boolean = () => false): () => void {
  const saver = { save, unsaved };
  savers.add(saver);
  return () => void savers.delete(saver);
}

/** For a page that cannot be held open: whether closing it now would lose something. */
export const hasUnsaved = (): boolean => [...savers].some((s) => s.unsaved());

/** Runs every save. It never fails: a save that cannot land must not keep the app open. */
export async function runSavers(): Promise<void> {
  await Promise.allSettled([...savers].map(async (s) => s.save()));
}

/** A field being typed in commits when it loses focus. */
export function commitFocused(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

export async function flushBeforeQuit(): Promise<void> {
  commitFocused(); // so it is saved too
  await runSavers();
}
