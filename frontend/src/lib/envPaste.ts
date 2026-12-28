// Pasting into a variable's value, which may be a private key of many lines.

/**
 * What pasting `text` over start..end makes of a one-line box's value, when the
 * text has line breaks worth keeping: the value, and where the cursor ends up.
 * Null when the box can take the paste itself.
 */
export function pasteLines(value: string, start: number, end: number, text: string): { value: string; caret: number } | null {
  const lines = text.replace(/\r\n?/g, '\n');
  // A line copied with its newline is still one line.
  if (!lines.replace(/\n+$/, '').includes('\n')) return null;
  return { value: value.slice(0, start) + lines + value.slice(end), caret: start + lines.length };
}
