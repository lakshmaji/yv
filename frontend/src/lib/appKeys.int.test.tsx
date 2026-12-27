// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import {
  appMode, editingCmd, maximizedCmd, setAppMode, setEditingCmd, setMaximizedCmd,
  setSearchQuery, setSidebarCollapsed, setSpotlightOpen, sidebarCollapsed, spotlightOpen, searchQuery,
} from '../store';
import { appKeydown } from './appKeys';

function press(key: string, mods: KeyboardEventInit = { metaKey: true }) {
  const e = new KeyboardEvent('keydown', { key, cancelable: true, ...mods });
  appKeydown(e);
  return e;
}

beforeEach(() => {
  setAppMode('commands');
  setEditingCmd(null);
  setMaximizedCmd(null);
  setSidebarCollapsed(false);
  setSpotlightOpen(false);
  setSearchQuery('');
});

const cases: { name: string; before?: () => void; key: string; mods?: KeyboardEventInit; want: () => unknown; is: unknown }[] = [
  { name: '⌘2 opens the board', key: '2', want: appMode, is: 'board' },
  { name: '⌘1 returns to the commands', before: () => setAppMode('board'), key: '1', want: appMode, is: 'commands' },
  { name: 'Ctrl+2 opens the board too', key: '2', mods: { ctrlKey: true }, want: appMode, is: 'board' },
  { name: '⌘K opens the search', key: 'k', want: spotlightOpen, is: true },
  { name: '⌘F opens the search empty', before: () => setSearchQuery('old'), key: 'f', want: searchQuery, is: '' },
  { name: '⌘B folds the sidebar away', key: 'b', want: sidebarCollapsed, is: true },
  {
    name: 'Escape closes a dialog', before: () => setEditingCmd('c1'),
    key: 'Escape', mods: {}, want: editingCmd, is: null,
  },
  {
    name: 'Escape restores a maximized terminal', before: () => setMaximizedCmd('c1'),
    key: 'Escape', mods: {}, want: maximizedCmd, is: null,
  },
  {
    name: 'Escape leaves the terminal maximized under a dialog', before: () => { setMaximizedCmd('c1'); setEditingCmd('c1'); },
    key: 'Escape', mods: {}, want: maximizedCmd, is: 'c1',
  },
];

describe('the app shortcuts', () => {
  it.each(cases)('$name', ({ before, key, mods, want, is }) => {
    before?.();
    press(key, mods);
    expect(want()).toBe(is);
  });
});
