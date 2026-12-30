// A press on the canvas has its default prevented, so that a drag selects no
// text, which also leaves the focus where it was: the board's keys would go on
// into a field the user has clicked away from.

/** Takes the focus off a field that was pressed away from. */
export function leaveField(e: PointerEvent) {
  const field = document.activeElement;
  if (field instanceof HTMLElement && field.matches('input, textarea, [role="combobox"]') && e.target !== field) field.blur();
}
