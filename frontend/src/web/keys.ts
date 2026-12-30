// What the desktop's appKeys does for the board, without the command runner's
// shortcuts, which would pull its Go calls into the web build.
import { dialogShowing, topDialog } from '../lib/dialogs';
import { escapeCloses } from '../lib/discardGuard';
import { keepTabIn } from '../lib/keepTabIn';
import { dismissNotice, notice } from '../lib/notify';
import { pressSave } from '../lib/saveDialog';
import { findInView } from '../lib/viewFind';

export function webKeydown(e: KeyboardEvent): void {
  const mod = e.metaKey || e.ctrlKey;
  const letter = e.shiftKey ? '' : e.key.toLowerCase();
  if (e.key === 'Tab') {
    const dialog = topDialog();
    if (dialog && !e.defaultPrevented) keepTabIn(dialog, e);
    return;
  }
  // Finds a component on an open board; elsewhere the browser's find is left be.
  if (mod && letter === 'f') {
    if (!dialogShowing() && findInView()) e.preventDefault();
    return;
  }
  if (mod && !e.shiftKey && !e.altKey && !e.repeat && (e.key === 'Enter' || letter === 's')) {
    // Ctrl+S would otherwise offer to save the web page.
    if (pressSave(topDialog()) || letter === 's') e.preventDefault();
    return;
  }
  if (e.key === 'Escape') {
    if (notice()) {
      e.preventDefault();
      dismissNotice();
      return;
    }
    // An editor with unsaved changes asks before Escape throws them away.
    if (!e.defaultPrevented && !escapeCloses()) e.preventDefault();
  }
}
