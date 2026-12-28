/**
 * Pure string manipulation behind the description toolbar buttons: given the
 * textarea's current text and selection, returns the new text and the
 * selection the caller should restore. No SolidJS, no DOM, so it is testable
 * without mounting EditCommandModal.
 */
import type { Platform } from './platform';

export type MarkdownOp = 'bold' | 'italic' | 'code' | 'link' | 'list';

export interface MarkdownInsert {
  text: string;
  start: number;
  end: number;
}

const WRAP: Record<'bold' | 'italic' | 'code', string> = { bold: '**', italic: '_', code: '`' };

interface Keys { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }

/** The formatting a key press asks for: ⌘B or ⌘I (Ctrl elsewhere; on macOS Ctrl+B moves the cursor). */
export function shortcutOp(e: Keys, p: Platform): MarkdownOp | null {
  if (!(p === 'mac' ? e.metaKey : e.ctrlKey) || e.shiftKey || e.altKey) return null;
  const key = e.key.toLowerCase();
  return key === 'b' ? 'bold' : key === 'i' ? 'italic' : null;
}

/** Whether text on either side runs into what is between: a `_` there is part of
 *  a word, as in DB_HOST_NAME, and not italics. */
const inWord = (before: string, after: string) => /[\p{L}\p{N}]$/u.test(before) || /^[\p{L}\p{N}]/u.test(after);
const withoutWordJoins = (s: string) => s.replace(/([\p{L}\p{N}])_+(?=[\p{L}\p{N}])/gu, '$1');
/** Whether a `_` put on either side would make no italics in Markdown: it would
 *  touch a letter, a digit or another `_`, if only past bold's `*`s. A `*` does
 *  there. */
const needsStar = (before: string, after: string) => /[\p{L}\p{N}_]\**$/u.test(before) || /^\**[\p{L}\p{N}_]/u.test(after);
/** One `*` on each side is italics, two are bold, three are both. */
const italicStars = (before: string, after: string) =>
  Math.min(before.length - before.replace(/\*+$/, '').length, after.length - after.replace(/^\*+/, '').length) % 2 === 1;

/** The text with `marker` taken off what is selected, or null when it is not on it. */
function unwrap(before: string, selected: string, after: string, marker: string): MarkdownInsert | null {
  const n = marker.length;
  const underscore = marker === '_';
  const star = marker === '*';
  // With nothing selected the pair round the cursor is the one just put there.
  const partOfName = (left: string, right: string) => underscore && !!selected && inWord(left, right);
  // Round the selection: **|word|**
  if (before.endsWith(marker) && after.startsWith(marker) && (!star || italicStars(before, after))
    && !partOfName(before.slice(0, -n), after.slice(n))) {
    const start = before.length - n;
    return { text: before.slice(0, start) + selected + after.slice(n), start, end: start + selected.length };
  }
  // Inside it: |**word**|
  const inner = selected.slice(n, -n);
  // What of the marker is left inside would pair with these instead.
  const others = underscore ? withoutWordJoins(inner) : star ? inner.replaceAll('**', '') : inner;
  if (selected.length > 2 * n && selected.startsWith(marker) && selected.endsWith(marker) && !others.includes(marker)
    && !partOfName(before, after)) {
    return { text: before + inner + after, start: before.length, end: before.length + inner.length };
  }
  return null;
}

export function applyMarkdownOp(text: string, start: number, end: number, op: MarkdownOp): MarkdownInsert {
  const before = text.slice(0, start);
  const selected = text.slice(start, end);
  const after = text.slice(end);

  if (op === 'bold' || op === 'italic' || op === 'code') {
    // Italics come off as `_` or `*`, whichever was put or written there.
    const off = unwrap(before, selected, after, WRAP[op]) ?? (op === 'italic' ? unwrap(before, selected, after, '*') : null);
    if (off) return off;
    const marker = op === 'italic' && needsStar(before, after) ? '*' : WRAP[op];
    const newText = before + marker + selected + marker + after;
    if (selected) return { text: newText, start, end: start + marker.length + selected.length + marker.length };
    const cursor = start + marker.length;
    return { text: newText, start: cursor, end: cursor };
  }

  if (op === 'link') {
    const label = selected || 'text';
    const newText = before + `[${label}](url)` + after;
    const labelStart = start + 1;
    return { text: newText, start: labelStart, end: labelStart + label.length };
  }

  // list — a template inserted at the cursor, not a multi-line prefix.
  const newText = before + '- ' + selected + after;
  const cursor = start + 2;
  return { text: newText, start: cursor, end: cursor + selected.length };
}
