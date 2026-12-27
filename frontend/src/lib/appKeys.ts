// The app's keyboard shortcuts as a function of the event and the store, so
// each binding can be tested without the whole app around it.
import {
  aboutModalOpen, editingCmd, editingShortcut, envModalOpen, maximizedCmd, previewingCmd,
  scanModalOpen, setAboutModalOpen, setAppMode, setEditingCmd, setEditingShortcut, setEnvModalOpen,
  setMaximizedCmd, setPreviewingCmd, setScanModalOpen, setSearchQuery, setSettingsModalOpen,
  setSettingsProjectId, setShortcutsModalOpen, setSidebarCollapsed, setSpotlightOpen,
  setUpdateModalOpen, settingsModalOpen, settingsProjectId, shortcutsModalOpen, sidebarCollapsed,
  updateModalOpen,
} from '../store';
import { stopAllCommands } from './commands';

/**
 * Whether anything is stacked over the app. Two callers ask: Escape, deciding
 * whether it should un-maximize a terminal or close a dialog, and the
 * background scan, deciding whether it may open its dialog unprompted.
 */
export function anyModalOpen(): boolean {
  return !!(editingCmd() || previewingCmd() || editingShortcut() || settingsProjectId() || envModalOpen() ||
    settingsModalOpen() || shortcutsModalOpen() || aboutModalOpen() ||
    updateModalOpen() || scanModalOpen());
}

export function appKeydown(e: KeyboardEvent): void {
  // ⌘1 / ⌘2 switch between the command runner and the board.
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === '1' || e.key === '2')) {
    e.preventDefault();
    setAppMode(e.key === '1' ? 'commands' : 'board');
    return;
  }
  // ⌘K / ⌘F open the global Spotlight search from anywhere in the app.
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'f')) {
    e.preventDefault();
    setSearchQuery('');
    setSpotlightOpen(true);
    return;
  }
  // ⌘B toggles the main project sidebar, VSCode-style.
  if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
    e.preventDefault();
    setSidebarCollapsed(!sidebarCollapsed());
    return;
  }
  // ⌘. (the macOS cancel gesture) stops every running command at once.
  if ((e.metaKey || e.ctrlKey) && e.key === '.') {
    e.preventDefault();
    void stopAllCommands();
    return;
  }
  if (e.key === 'Escape') {
    // A maximized terminal is below any modal, so it only yields to Esc
    // once nothing is stacked on top of it.
    if (maximizedCmd() && !anyModalOpen()) {
      setMaximizedCmd(null);
      return;
    }
    setEditingCmd(null);
    setPreviewingCmd(null);
    setEditingShortcut(null);
    setSettingsProjectId(null);
    setEnvModalOpen(false);
    setShortcutsModalOpen(false);
    setSettingsModalOpen(false);
    setAboutModalOpen(false);
    setUpdateModalOpen(false);
    // Deliberately leaves scanHits alone: dismissing without deciding is not
    // an answer, so the prompt returns on the next scan.
    setScanModalOpen(false);
  }
}
