import { describe, expect, it, vi } from 'vitest';
import { createRoot } from 'solid-js';
import type { BoardSide } from '../../types';
import { localPanels, requireOk, settingsPanels, toggleSide } from './panels';

describe('toggleSide', () => {
  const cases: { name: string; list: string[] | undefined; side: BoardSide; want: BoardSide[] }[] = [
    { name: 'collapse from nothing', list: undefined, side: 'left', want: ['left'] },
    { name: 'expand again', list: ['left'], side: 'left', want: [] },
    { name: 'keeps canonical order', list: ['bottom'], side: 'left', want: ['left', 'bottom'] },
    { name: 'drops unknown entries', list: ['top', 'right'], side: 'bottom', want: ['right', 'bottom'] },
    { name: 'drops duplicates', list: ['right', 'right'], side: 'left', want: ['left', 'right'] },
    { name: 'all three', list: ['left', 'right'], side: 'bottom', want: ['left', 'right', 'bottom'] },
  ];
  it.each(cases)('$name', ({ list, side, want }) => expect(toggleSide(list, side)).toEqual(want));
});

describe('localPanels', () => {
  it('toggles each side on its own', () => createRoot((dispose) => {
    const p = localPanels(['right']);
    expect([p.collapsed('left'), p.collapsed('right'), p.collapsed('bottom')]).toEqual([false, true, false]);
    p.toggle('left');
    p.toggle('right');
    expect([p.collapsed('left'), p.collapsed('right'), p.collapsed('bottom')]).toEqual([true, false, false]);
    dispose();
  }));
});

describe('settingsPanels', () => {
  it('updates the signal at once and persists the same list', async () => {
    let current: BoardSide[] | undefined;
    const save = vi.fn(async () => '');
    const p = settingsPanels(() => current, (n) => { current = n; }, save);
    p.toggle('bottom');
    expect(p.collapsed('bottom')).toBe(true);
    expect(save).toHaveBeenCalledWith(['bottom']);
    p.toggle('left');
    expect(save).toHaveBeenLastCalledWith(['left', 'bottom']);
  });

  it('a failed save does not throw', async () => {
    const p = settingsPanels(() => [], () => {}, async () => { throw new Error('disk full'); });
    expect(() => p.toggle('left')).not.toThrow();
  });
});

describe('requireOk', () => {
  // App.SaveBoardCollapsed answers "ok" on success, so an empty or any other
  // reply is a failure, never the other way round.
  const cases: { name: string; reply: string; rejects: string | null }[] = [
    { name: '"ok" is success', reply: 'ok', rejects: null },
    { name: 'an error reply rejects with it', reply: 'error: disk full', rejects: 'error: disk full' },
    { name: 'an empty reply is not success', reply: '', rejects: '' },
  ];
  it.each(cases)('$name', async ({ reply, rejects }) => {
    const call = vi.fn(async () => reply);
    const run = requireOk(call)(['left']);
    if (rejects === null) await expect(run).resolves.toBeUndefined();
    else await expect(run).rejects.toThrow(new Error(rejects));
    expect(call).toHaveBeenCalledWith(['left']);
  });
});
