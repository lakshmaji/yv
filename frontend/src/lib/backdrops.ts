/**
 * A drag that starts inside a dialog and ends outside it, such as selecting
 * text in a field, arrives as a click on the backdrop, and closed the dialog
 * with everything typed in it. Only a press and release both on the backdrop
 * get through to the dialog.
 */
const BACKDROPS = '.modal-overlay, #spotlight-overlay';

export function guardBackdrops(): () => void {
  let pressed: EventTarget | null = null;
  let released: EventTarget | null = null;
  const down = (e: Event) => {
    pressed = e.target;
  };
  const up = (e: Event) => {
    released = e.target;
  };
  // Capture on the document, ahead of the handlers Solid delegates there.
  const click = (e: Event) => {
    const t = e.target;
    if (t instanceof Element && t.matches(BACKDROPS) && (pressed !== t || released !== t)) e.stopPropagation();
  };
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('click', click, true);
  return () => {
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('click', click, true);
  };
}
