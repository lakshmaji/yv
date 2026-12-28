import { describe, expect, it } from 'vitest';
import { pasteLines } from './envPaste';

describe('pasteLines', () => {
  const cases: { name: string; value: string; start: number; end: number; text: string; want: { value: string; caret: number } | null }[] = [
    { name: 'leaves a single line to the box', value: '', start: 0, end: 0, text: 'token', want: null },
    { name: 'leaves a line copied with its newline to the box', value: '', start: 0, end: 0, text: 'token\r\n\n', want: null },
    { name: 'keeps line breaks, and the one at the end', value: '', start: 0, end: 0, text: 'a\nb\n', want: { value: 'a\nb\n', caret: 4 } },
    { name: 'makes Windows line endings plain ones', value: '', start: 0, end: 0, text: 'a\r\nb\rc', want: { value: 'a\nb\nc', caret: 5 } },
    { name: 'replaces the selection', value: 'key=old;', start: 4, end: 7, text: 'a\nb', want: { value: 'key=a\nb;', caret: 7 } },
  ];
  it.each(cases)('$name', ({ value, start, end, text, want }) => {
    expect(pasteLines(value, start, end, text)).toEqual(want);
  });
});
