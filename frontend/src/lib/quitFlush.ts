/**
 * Saves that must land before the app closes: what only the webview holds, such
 * as board edits waiting to be written. Go holds the quit until they have run
 * (app_quit.go).
 */
const savers = new Set<() => Promise<void>>();

export function saveBeforeQuit(save: () => Promise<void>): () => void {
  savers.add(save);
  return () => void savers.delete(save);
}

/** Runs every save. It never fails: a save that cannot land must not keep the app open. */
export async function flushBeforeQuit(): Promise<void> {
  // A field being typed in commits when it loses focus, so it is saved too.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  await Promise.allSettled([...savers].map(async (save) => save()));
}
