// Which dialogs are on screen, and which is on top. Each tab hides the other's
// without unmounting them, so being in the page is not the same as being there
// to answer a key.
import { onCleanup, onMount } from 'solid-js';
import { appMode, type AppMode } from '../store';

/** What each tab keeps mounted and hidden, as the board-mode rules in styles.css do. */
const HIDDEN: Record<AppMode, string> = { commands: '.board-view', board: '#sidebar, #groups-panel, #main' };

const inView = (selector: string, mode: AppMode) =>
  [...document.querySelectorAll(selector)].filter((el) => !el.closest(HIDDEN[mode]));

/** The dialogs in view on the tab `mode`, in the order they are drawn. */
export const dialogsInView = (mode: AppMode = appMode()) => inView('.modal-overlay', mode);

export const dialogShowing = (mode?: AppMode) => dialogsInView(mode).length > 0;

/** The dialog or search drawn over the others, leaving out the one holding
 *  `without`. App draws the search and the message last, so the order in the
 *  page is the order on screen. */
export const topDialog = (without?: Element): Element | undefined =>
  inView('.modal-overlay, #spotlight-overlay', appMode()).filter((el) => !without || !el.contains(without)).at(-1);

/** Whether `el` is in view with nothing drawn over it. */
export const isTop = (el: Element | undefined) => !!el && topDialog() === el;

/**
 * A dialog's keys. They are heard on the window, so they work wherever in it
 * the focus went, and only while it is on top and nothing has taken the key.
 */
export function onDialogKey(dialog: () => Element | undefined, handle: (e: KeyboardEvent) => void): void {
  const onKey = (e: KeyboardEvent) => {
    if (!e.defaultPrevented && isTop(dialog())) handle(e);
  };
  onMount(() => window.addEventListener('keydown', onKey));
  onCleanup(() => window.removeEventListener('keydown', onKey));
}
