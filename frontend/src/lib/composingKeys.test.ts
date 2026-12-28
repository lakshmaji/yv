import { describe, expect, it } from 'vitest';
import { isComposing } from './composingKeys';

describe('a key that belongs to the input method', () => {
  it.each([
    { name: 'one during a composition', key: { isComposing: true, keyCode: 13 }, want: true },
    { name: "WebKit's Enter that ends one", key: { isComposing: false, keyCode: 229 }, want: true },
    { name: 'a plain Enter', key: { isComposing: false, keyCode: 13 }, want: false },
    { name: 'a plain Escape', key: { isComposing: false, keyCode: 27 }, want: false },
  ])('$name', ({ key, want }) => {
    expect(isComposing(key)).toBe(want);
  });
});
