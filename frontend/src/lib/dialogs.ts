// Which dialogs are on screen. Each tab hides the other's without unmounting
// them, so being in the page is not the same as being there to answer a key.
import { appMode, type AppMode } from '../store';

/** What each tab keeps mounted and hidden, as the board-mode rules in styles.css do. */
const HIDDEN: Record<AppMode, string> = { commands: '.board-view', board: '#sidebar, #groups-panel, #main' };

/** The dialogs in view on the tab `mode`, in the order they are drawn. */
export function dialogsInView(mode: AppMode = appMode()): Element[] {
  return [...document.querySelectorAll('.modal-overlay')].filter((el) => !el.closest(HIDDEN[mode]));
}

export const dialogShowing = (mode?: AppMode) => dialogsInView(mode).length > 0;
