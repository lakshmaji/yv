// Tab stays in the dialog in front. The page behind it still takes focus, and
// what is typed there lands in a form nobody can see.

const FIELDS = 'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled)';
/** What a dialog with no fields is gone round by. */
const ACTIONS = 'button:not(:disabled), a[href]';

/** Tab or Shift+Tab pressed while `dialog` is in front. */
export function keepTabIn(dialog: Element, e: KeyboardEvent): void {
  const step = e.shiftKey ? -1 : 1;
  const fields = [...dialog.querySelectorAll<HTMLElement>(FIELDS)];
  // In a dialog with fields the webview picks the next stop, as it always does.
  // It moves after this event, so a move out of the dialog is undone then.
  if (fields.length && dialog.contains(document.activeElement)) {
    setTimeout(() => {
      if (dialog.isConnected && !dialog.contains(document.activeElement)) fields.at(step > 0 ? 0 : -1)?.focus();
    });
    return;
  }
  // From the page, or round a dialog that only asks something: on macOS the
  // webview would never Tab to its buttons.
  e.preventDefault();
  const stops = fields.length ? fields : [...dialog.querySelectorAll<HTMLElement>(ACTIONS)];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const from = at < 0 && step < 0 ? 0 : at;
  stops.at((from + step) % stops.length)?.focus();
}
