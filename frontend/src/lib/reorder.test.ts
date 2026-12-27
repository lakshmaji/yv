import { describe, expect, it } from 'vitest';
import { moveItem, slotAt } from './reorder';

describe('moveItem', () => {
  const cases: { name: string; from: number; to: number; want: string }[] = [
    { name: 'moves down', from: 0, to: 2, want: 'bcad' },
    { name: 'moves up', from: 3, to: 1, want: 'adbc' },
    { name: 'stays', from: 2, to: 2, want: 'abcd' },
    { name: 'ignores an item that is not there', from: -1, to: 0, want: 'abcd' },
  ];
  it.each(cases)('$name', ({ from, to, want }) => {
    expect(moveItem([...'abcd'], from, to).join('')).toBe(want);
  });
});

describe('slotAt', () => {
  const cases: { name: string; y: number; want: number }[] = [
    { name: 'above everything', y: 10, want: 0 },
    { name: 'past the first middle', y: 46, want: 1 },
    { name: 'below everything', y: 200, want: 3 },
  ];
  it.each(cases)('$name', ({ y, want }) => {
    expect(slotAt([45, 75, 105], y)).toBe(want);
  });
});
