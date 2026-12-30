// Board keyboard shortcuts as a pure function of the store and the event, so
// every binding is testable without a DOM to dispatch into.
import { dialogShowing } from '../../lib/dialogs';
import type { BoardStore } from '../store';
import type { PanelControl } from './panels';

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA'].includes(el.tagName) || el.getAttribute?.('role') === 'combobox');
}

// Controls that Space activates: there it presses the control, not Play.
const SPACE_CONTROLS = 'button, a[href], summary, [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"]';

function spaceActivates(t: EventTarget | null) {
  return t instanceof Element && !!t.closest(SPACE_CONTROLS);
}

/** Board keyboard shortcuts, active only while the Board tab is showing. */
export function boardKeydown(s: BoardStore, e: KeyboardEvent, panels?: PanelControl): boolean {
  // Taken already, by a dialog that has closed itself on it, say.
  if (e.defaultPrevented || isTyping(e.target)) return false;
  // A dialog or the search owns the keyboard: Escape closes it rather than
  // leaving a level, and ⌘Z or Delete must not change the board behind it.
  if (typeof document !== 'undefined' && (dialogShowing('board') || document.getElementById('spotlight-overlay'))) return false;
  const mod = e.metaKey || e.ctrlKey;
  const hasTrace = !!s.trace();
  if (mod && e.key.toLowerCase() === 'z') {
    if (e.shiftKey) s.redo();
    else s.undo();
    return true;
  }
  if (mod && e.key.toLowerCase() === 'y') {
    s.redo();
    return true;
  }
  // ⌘B folds the components, as it does the runner's sidebar. With
  // no board open they are the way in, and stay.
  if (mod && e.key.toLowerCase() === 'b') {
    if (!s.board() || !panels) return false;
    panels.toggle('left');
    return true;
  }
  if (mod) return false;
  switch (e.key) {
    case ' ':
      if (!hasTrace || spaceActivates(e.target)) return false;
      s.replay({ type: 'toggle' });
      return true;
    case 'ArrowRight':
      if (!hasTrace) return false;
      s.replay({ type: 'stepForward' });
      return true;
    case 'ArrowLeft':
      if (!hasTrace) return false;
      s.replay({ type: 'stepBack' });
      return true;
    case 'Home':
      if (!hasTrace) return false;
      s.replay({ type: 'first' });
      return true;
    case 'End':
      if (!hasTrace) return false;
      s.replay({ type: 'last' });
      return true;
    case 'l':
    case 'L':
      if (!s.board() || e.shiftKey) return false;
      s.setTool('line');
      return true;
    case 'v':
    case 'V':
      if (!s.board() || e.shiftKey) return false;
      s.setTool('select');
      return true;
    case 'Escape': {
      // Put the line tool down first.
      if (s.tool() === 'line') {
        s.setTool('select');
        return true;
      }
      // Then let go of a highlighted arrow; only then leave. (A selected box
      // does not stop Escape: going up selects the box you came out of.)
      if (s.selection()?.kind === 'relation') {
        s.setSelection(null);
        return true;
      }
      if (s.view() === 'birdseye') {
        s.setView('levels');
        return true;
      }
      return s.up();
    }
    case 'Delete':
    case 'Backspace': {
      const sel = s.selection();
      if (s.mode() !== 'edit' || s.view() === 'birdseye' || !sel) return false;
      if (sel.kind === 'element') return s.edit({ type: 'deleteElement', id: sel.id });
      if (sel.kind === 'relation') return s.edit({ type: 'deleteRelation', id: sel.id });
      return false;
    }
  }
  return false;
}
