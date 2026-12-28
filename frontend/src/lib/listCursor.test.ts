import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { createListCursor } from './listCursor';

const pressed = (key: string) => ({ key, preventDefault: vi.fn() }) as unknown as KeyboardEvent;
const at = (clientX: number, clientY: number) => ({ clientX, clientY }) as MouseEvent;

describe('the keys', () => {
  const cases: { name: string; count: number; keys: string[]; want: number; taken: boolean }[] = [
    { name: '↓ goes down', count: 3, keys: ['ArrowDown'], want: 1, taken: true },
    { name: '↑ from the top goes to the bottom', count: 3, keys: ['ArrowUp'], want: 2, taken: true },
    { name: '↓ from the bottom goes to the top', count: 3, keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'], want: 0, taken: true },
    { name: 'an empty list has nowhere to go', count: 0, keys: ['ArrowDown'], want: 0, taken: true },
    { name: 'other keys are left to the field', count: 3, keys: ['a'], want: 0, taken: false },
  ];
  it.each(cases)('$name', ({ count, keys, want, taken }) => {
    const list = createRoot(() => createListCursor(() => count, () => undefined));
    for (const key of keys) {
      const e = pressed(key);
      expect(list.key(e)).toBe(taken);
      expect(vi.mocked(e.preventDefault).mock.calls).toHaveLength(taken ? 1 : 0);
    }
    expect(list.cursor()).toBe(want);
  });
});

describe('the pointer', () => {
  const cases: { name: string; seen?: [number, number]; row: [number, number]; want: number }[] = [
    { name: 'a first sighting picks nothing', row: [5, 5], want: 0 },
    { name: 'a pointer that has not moved picks nothing', seen: [5, 5], row: [5, 5], want: 0 },
    { name: 'a pointer that has moved picks the row under it', seen: [5, 5], row: [5, 40], want: 2 },
  ];
  it.each(cases)('$name', ({ seen, row, want }) => {
    const list = createRoot(() => createListCursor(() => 3, () => undefined));
    if (seen) list.track(at(...seen));
    list.point(at(...row), 2);
    expect(list.cursor()).toBe(want);
  });
});
