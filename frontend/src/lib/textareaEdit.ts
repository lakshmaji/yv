// Changing a textarea's text from code and keeping its own undo: assigning
// .value throws the undo history away, inserting as typing does not.

/** The smallest splice that turns `from` into `to`: [start, end) of `from` becomes `text`. */
export function splice(from: string, to: string): { start: number; end: number; text: string } {
  const most = Math.min(from.length, to.length);
  let start = 0;
  while (start < most && from[start] === to[start]) start++;
  let tail = 0;
  while (tail < most - start && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  return { start, end: from.length - tail, text: to.slice(start, to.length - tail) };
}

/** Makes the text of `el` `text`, as one edit its undo can take back, and fires input. */
export function replaceText(el: HTMLTextAreaElement, text: string): void {
  if (el.value === text) return;
  const change = splice(el.value, text);
  // Left and entered again, or WebKit folds this into the typing before it
  // and one undo takes back both.
  el.blur();
  el.focus();
  el.setSelectionRange(change.start, change.end);
  // Deprecated, and still the only way into the undo history. jsdom has none.
  const typed = typeof document.execCommand === 'function'
    && document.execCommand(change.text ? 'insertText' : 'delete', false, change.text);
  if (typed && el.value === text) return;
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
