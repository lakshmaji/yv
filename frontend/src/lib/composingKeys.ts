/**
 * An input method builds a word over several keys, and the Enter or Escape that
 * takes or drops it belongs to the input method, not the app: without this,
 * Enter on a half-written name renamed it, sent it, or ran a search result.
 */
export function isComposing(e: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
  // WebKit reports the Enter that ends a composition with isComposing already
  // false, and only keyCode 229 says whose it was.
  return e.isComposing || e.keyCode === 229;
}

/** Keeps those keys from every listener and handler added after this one. */
export function guardComposing(): () => void {
  const keydown = (e: KeyboardEvent) => {
    if (isComposing(e)) e.stopImmediatePropagation();
  };
  // Capture on the window comes first of all, Solid's delegated handlers included.
  window.addEventListener('keydown', keydown, true);
  return () => window.removeEventListener('keydown', keydown, true);
}
