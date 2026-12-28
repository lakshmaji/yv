import { describe, expect, it } from 'vitest';
import { sameData } from './sameData';

describe('sameData', () => {
  it.each<{ name: string; a: unknown; b: unknown; want: boolean }>([
    { name: 'equal nested values', a: { l: [{ n: 1 }] }, b: { l: [{ n: 1 }] }, want: true },
    { name: 'a field set to undefined is one left out', a: { n: 1, m: undefined }, b: { n: 1 }, want: true },
    { name: 'the order of fields does not matter', a: { n: 1, m: 2 }, b: { m: 2, n: 1 }, want: true },
    { name: 'a changed value', a: { l: [{ n: 1 }] }, b: { l: [{ n: 2 }] }, want: false },
    { name: 'an added field', a: { n: 1 }, b: { n: 1, m: 0 }, want: false },
    { name: 'a longer list', a: [1], b: [1, 2], want: false },
    { name: 'a list is not an object', a: [], b: {}, want: false },
    { name: 'null is not an object', a: null, b: {}, want: false },
    { name: 'a number is not its spelling', a: 1, b: '1', want: false },
  ])('$name', ({ a, b, want }) => {
    expect(sameData(a, b)).toBe(want);
    expect(sameData(b, a)).toBe(want);
  });
});
