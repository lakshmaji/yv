import { describe, expect, it } from 'vitest';
import { PANELS_KEY, storedPanels } from './panels';

const storage = (saved: string | null) => {
  const values = new Map<string, string>(saved === null ? [] : [[PANELS_KEY, saved]]);
  return { values, getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) };
};

describe('storedPanels', () => {
  it.each<{ name: string; saved: string | null; left: boolean; after: string }>([
    { name: 'starts open', saved: null, left: false, after: '["left"]' },
    { name: 'starts as it was left', saved: '["left"]', left: true, after: '[]' },
    { name: 'keeps the other panels', saved: '["right"]', left: false, after: '["left","right"]' },
    { name: 'ignores what is not JSON', saved: '{', left: false, after: '["left"]' },
    { name: 'ignores what is not a list', saved: '"left"', left: false, after: '["left"]' },
  ])('$name', async ({ saved, left, after }) => {
    const s = storage(saved);
    const panels = storedPanels(s);
    expect(panels.collapsed('left')).toBe(left);
    panels.toggle('left');
    await Promise.resolve();
    expect(s.values.get(PANELS_KEY)).toBe(after);
  });
});
