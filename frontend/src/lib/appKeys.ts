// The app's keyboard shortcuts as a function of the event and the store, so
// each binding can be tested without the whole app around it.
import {
  aboutModalOpen, activeView, appMode, editingCmd, editingShortcut, envModalOpen, maximizedCmd, previewingCmd,
  scanModalOpen, setAboutModalOpen, setAppMode, setEditingCmd, setEditingShortcut, setEnvModalOpen,
  setMaximizedCmd, setPreviewingCmd, setScanModalOpen, setSearchQuery, setSettingsModalOpen,
  setSettingsProjectId, setShortcutsModalOpen, setSidebarCollapsed, setSpotlightOpen,
  setUpdateModalOpen, settingsModalOpen, settingsProjectId, shortcutsModalOpen, sidebarCollapsed,
  spotlightOpen, updateModalOpen, incomingConnect, incomingShare,
} from '../store';
import { stopAllCommands } from './commands';
import { dialogShowing, dialogsInView } from './dialogs';
import { escapeCloses } from './discardGuard';
import { keepTabIn } from './keepTabIn';
import { dismissNotice, notice } from './notify';
import { pressSave } from './saveDialog';
import { findInView } from './viewFind';

/**
 * Whether anything is stacked over the app. Two callers ask: Escape, deciding
 * whether it should un-maximize a terminal, and the background scan, deciding
 * whether it may open its dialog unprompted. The discovery and board dialogs
 * have no signal here and are found on screen.
 */
export function anyModalOpen(): boolean {
  return workDialogOpen() || shortcutsModalOpen() || aboutModalOpen() || updateModalOpen() || spotlightOpen() ||
    dialogShowing();
}

/** The app's dialogs other than the information ones: the editors, a
 *  description and the scan. Escape closes these together. */
function workDialogOpen(): boolean {
  return !!(editingCmd() || previewingCmd() || editingShortcut() || settingsProjectId() || envModalOpen() ||
    settingsModalOpen() || scanModalOpen());
}

/** The dialog the keys are in, else the one drawn last. */
function frontDialog(): Element | undefined {
  const dialogs = dialogsInView();
  const focused = document.activeElement?.closest('.modal-overlay');
  return focused && dialogs.includes(focused) ? focused : dialogs.at(-1);
}

/** The dialogs that only tell, drawn over whatever was open (App puts them
 *  after the editors): Escape closes the front one alone, and asks nothing of
 *  an editor under it. */
function closeInfoDialog(): boolean {
  const front = [
    [updateModalOpen, setUpdateModalOpen] as const,
    [aboutModalOpen, setAboutModalOpen] as const,
    [shortcutsModalOpen, setShortcutsModalOpen] as const,
  ].find(([open]) => open());
  front?.[1](false);
  return !!front;
}

export function appKeydown(e: KeyboardEvent): void {
  if (e.key === 'Tab') {
    const dialog = frontDialog() ?? document.getElementById('spotlight-overlay');
    if (dialog && !e.defaultPrevented) keepTabIn(dialog, e);
    return;
  }
  // ⌘1 / ⌘2 switch between the command runner and the board.
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === '1' || e.key === '2')) {
    e.preventDefault();
    setAppMode(e.key === '1' ? 'commands' : 'board');
    return;
  }
  // ⌘K / ⌘F open the global Spotlight search from anywhere in the app, but not
  // over a dialog: picking a result would change what an open form is editing.
  // ⌘F asks the view in front first: on an open board it finds a component.
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'f')) {
    e.preventDefault();
    if (dialogShowing() || (e.key === 'f' && !spotlightOpen() && findInView())) return;
    setSearchQuery('');
    setSpotlightOpen(true);
    return;
  }
  // ⌘B toggles the main project sidebar, VSCode-style, and nothing moves under
  // a dialog. On the Board tab it is left unanswered for the board, which folds
  // its own left panel (board/components/keyboard.ts).
  if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
    if (appMode() === 'board') return;
    e.preventDefault();
    if (!dialogShowing()) setSidebarCollapsed(!sidebarCollapsed());
    return;
  }
  // ⌘. (the macOS cancel gesture) stops every running command at once.
  if ((e.metaKey || e.ctrlKey) && e.key === '.') {
    e.preventDefault();
    void stopAllCommands();
    return;
  }
  // ⌘↵ and ⌘S save the editor in front; under a device's prompt, nothing.
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && !e.repeat && (e.key === 'Enter' || e.key.toLowerCase() === 's')) {
    if (!incomingShare() && !incomingConnect() && pressSave(frontDialog())) e.preventDefault();
    return;
  }
  if (e.key === 'Escape') {
    // A message is on top of everything, so Escape closes only it.
    if (notice()) {
      e.preventDefault();
      dismissNotice();
      return;
    }
    // The search closes itself, and only itself. A device's prompt answers its
    // own Escape, and the form it arrived over is left as it was.
    if (e.defaultPrevented || spotlightOpen() || incomingShare() || incomingConnect()) return;
    if (closeInfoDialog()) {
      e.preventDefault();
      return;
    }
    // A maximized terminal is below any modal, so it only yields to Esc
    // once nothing is stacked on top of it, and only while it is on screen.
    if (maximizedCmd() && appMode() === 'commands' && activeView() === 'commands' && !anyModalOpen()) {
      e.preventDefault();
      setMaximizedCmd(null);
      return;
    }
    // An editor with unsaved changes asks before Escape throws them away.
    if (!escapeCloses()) {
      e.preventDefault();
      return;
    }
    // Answered, if it closes something: the board behind must not go up a
    // level on the same key.
    if (workDialogOpen()) e.preventDefault();
    setEditingCmd(null);
    setPreviewingCmd(null);
    setEditingShortcut(null);
    setSettingsProjectId(null);
    setEnvModalOpen(false);
    setSettingsModalOpen(false);
    // Deliberately leaves scanHits alone: dismissing without deciding is not
    // an answer, so the prompt returns on the next scan.
    setScanModalOpen(false);
  }
}
