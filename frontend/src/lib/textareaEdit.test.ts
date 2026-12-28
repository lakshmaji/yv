import { describe, expect, it } from 'vitest';
import { splice } from './textareaEdit';

describe('splice', () => {
  const cases: { name: string; from: string; to: string; want: { start: number; end: number; text: string } }[] = [
    { name: 'wraps a word', from: 'hello world', to: 'hello **world**', want: { start: 6, end: 11, text: '**world**' } },
    { name: 'inserts into the middle', from: 'ab', to: 'a__b', want: { start: 1, end: 1, text: '__' } },
    { name: 'takes markers off', from: 'a **b** c', to: 'a b c', want: { start: 2, end: 7, text: 'b' } },
    { name: 'removes what is left over', from: '****', to: '', want: { start: 0, end: 4, text: '' } },
    // The shared tail never overlaps the shared start.
    { name: 'repeats a character', from: 'aa', to: 'aaa', want: { start: 2, end: 2, text: 'a' } },
    { name: 'finds nothing to change', from: 'same', to: 'same', want: { start: 4, end: 4, text: '' } },
  ];
  it.each(cases)('$name', ({ from, to, want }) => {
    expect(splice(from, to)).toEqual(want);
    const { start, end, text } = splice(from, to);
    expect(from.slice(0, start) + text + from.slice(end)).toBe(to);
  });
});
