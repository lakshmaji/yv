// Tab stays in the dialog in front. The page behind it still takes focus, and
// what is typed there lands in a form nobody can see.

const FIELDS = 'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), button[role="combobox"]:not(:disabled)';
/** What a dialog with no fields is gone round by. */
const ACTIONS = 'button:not(:disabled), a[href]';

/** Focuses the first of `stops` that takes it, going by `step` from `start`:
 *  one folded away in a closed <details> will not. */
function focusFrom(stops: HTMLElement[], start: number, step: number): void {
  for (let i = 0; i < stops.length; i++) {
    const stop = stops.at((start + i * step) % stops.length);
    stop?.focus();
    if (document.activeElement === stop) return;
  }
}

/** Tab or Shift+Tab pressed while `dialog` is in front. */
export function keepTabIn(dialog: Element, e: KeyboardEvent): void {
  const step = e.shiftKey ? -1 : 1;
  const fields = [...dialog.querySelectorAll<HTMLElement>(FIELDS)];
  // In a dialog with fields the webview picks the next stop, as it always does.
  // It moves after this event, so a move out of the dialog is undone then.
  if (fields.length && dialog.contains(document.activeElement)) {
    setTimeout(() => {
      if (dialog.isConnected && !dialog.contains(document.activeElement)) focusFrom(fields, step > 0 ? 0 : -1, step);
    });
    return;
  }
  // From the page, or round a dialog that only asks something: on macOS the
  // webview would never Tab to its buttons.
  e.preventDefault();
  const stops = fields.length ? fields : [...dialog.querySelectorAll<HTMLElement>(ACTIONS)];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const from = at < 0 && step < 0 ? 0 : at;
  focusFrom(stops, from + step, step);
}
