// What ⌘↵ and ⌘S do in an editor dialog: the same as a press on its Save.

/**
 * Presses the Save button `dialog` marks with data-save; false when it marks
 * none, so the keys are left to whoever else wants them. Only an editor marks
 * one, never the button that answers a prompt.
 */
export function pressSave(dialog: Element | undefined): boolean {
  // The last: a dialog opened from inside another comes before its footer.
  const save = [...(dialog?.querySelectorAll<HTMLElement>('[data-save]') ?? [])].at(-1);
  if (!save) return false;
  // A field that keeps its value when it is left (a JSON box, a drawing's text)
  // does so first, as it would for a click.
  const from = document.activeElement;
  if (from instanceof HTMLElement) from.blur();
  save.click();
  // Still open, on a field that is wrong say: typing carries on where it was.
  if (from instanceof HTMLElement && from.isConnected) from.focus();
  return true;
}
