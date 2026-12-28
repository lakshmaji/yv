import { describe, expect, it } from 'vitest';
import { firstChars } from './firstChars';

describe('firstChars', () => {
  it.each<{ name: string; text: string; n: number; want: string }>([
    { name: 'plain letters', text: 'shop', n: 2, want: 'sh' },
    { name: 'an emoji on the cut stays whole', text: 'a🔥b', n: 2, want: 'a🔥' },
    { name: 'an emoji counts as one', text: '🚀api', n: 2, want: '🚀a' },
    { name: 'shorter than asked', text: 'a', n: 3, want: 'a' },
    { name: 'nothing', text: '', n: 2, want: '' },
  ])('$name', ({ text, n, want }) => {
    expect(firstChars(text, n)).toBe(want);
  });
});
