// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

const go = vi.hoisted(() => {
  const state = { saved: [] as unknown[], result: 'ok' };
  (window as unknown as { go: unknown }).go = { main: { App: {
    SaveProjects: async (p: unknown) => {
      state.saved.push(JSON.parse(JSON.stringify(p)));
      return state.result;
    },
  } } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return state;
});

import { projects, setEditingShortcut, setProjects, setSelectedId } from '../../store';
import { dismissNotice, notice } from '../../lib/notify';
import ShortcutModal from './ShortcutModal';

const command = (id: string) => ({ id, label: id.toUpperCase(), command: `run ${id}`, group: '' });

// jsdom lays nothing out: each row is 30px tall, in the order it is in the list.
beforeEach(() => {
  while (notice()) dismissNotice();
  go.saved = [];
  go.result = 'ok';
  setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: ['a', 'b', 'c', 'd'].map(command) }]);
  setSelectedId('p');
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const i = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
    return { top: i * 30, height: 30, bottom: i * 30 + 30 } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  setEditingShortcut(null);
  vi.restoreAllMocks();
});

const rows = () => [...document.querySelectorAll<HTMLElement>('.sc-cmd-checkbox-row')].map((r) => r.dataset.cmdid);
const handle = (id: string) => document.querySelector(`[data-cmdid="${id}"] .sc-drag-handle`)!;

describe('opening the dialog', () => {
  it('starts on the name, so it can be typed at once', async () => {
    render(() => <ShortcutModal />);
    setEditingShortcut('new');
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByPlaceholderText(/Shortcut name/)));
  });
});

describe('ordering the steps of a shortcut', () => {
  it('shows and saves the order they are dragged into', async () => {
    setEditingShortcut('new');
    render(() => <ShortcutModal />);
    // Held, or WebKit starts a selection that cancels the drag.
    expect(fireEvent.pointerDown(handle('a'), { button: 0, clientY: 15 })).toBe(false);
    fireEvent.pointerMove(window, { clientY: 80 });
    fireEvent.pointerUp(window);
    expect(rows()).toEqual(['b', 'c', 'a', 'd']);
    fireEvent.pointerDown(handle('d'), { button: 0, clientY: 105 });
    fireEvent.pointerMove(window, { clientY: 5 });
    fireEvent.pointerUp(window);
    fireEvent.pointerMove(window, { clientY: 200 });
    expect(rows()).toEqual(['d', 'b', 'c', 'a']);

    for (const id of ['a', 'b', 'd']) fireEvent.click(document.querySelector(`[data-cmdid="${id}"] input`)!);
    fireEvent.input(screen.getByPlaceholderText(/Shortcut name/), { target: { value: 'ship' } });
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(projects[0].shortcuts).toHaveLength(1));
    expect(projects[0].shortcuts![0].commandIds).toEqual(['d', 'b', 'a']);
  });

  // The dialog stays open until the save is back, and each press of Save, or of
  // ⌘↵, before then made another shortcut.
  it('makes one shortcut when Save is pressed again before it is back', async () => {
    setEditingShortcut('new');
    render(() => <ShortcutModal />);
    fireEvent.click(document.querySelector('[data-cmdid="a"] input')!);
    fireEvent.input(screen.getByPlaceholderText(/Shortcut name/), { target: { value: 'ship' } });
    const save = screen.getByText('Save');
    fireEvent.click(save);
    fireEvent.click(save);
    await vi.waitFor(() => expect(screen.queryByPlaceholderText(/Shortcut name/)).toBeNull());
    expect(projects[0].shortcuts).toHaveLength(1);
  });

  it('keeps what was chosen when the save fails', async () => {
    go.result = 'error: disk full';
    setProjects(0, 'shortcuts', [{ id: 's', name: 'ship', commandIds: ['a'] }]);
    setEditingShortcut('s');
    render(() => <ShortcutModal />);
    fireEvent.click(document.querySelector('[data-cmdid="c"] input')!);
    fireEvent.input(screen.getByPlaceholderText(/Shortcut name/), { target: { value: 'ship all' } });
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(notice()).toContain('Save failed'));
    expect(projects[0].shortcuts![0].name).toBe('ship');
    expect(screen.getByPlaceholderText<HTMLInputElement>(/Shortcut name/).value).toBe('ship all');
    expect(document.querySelector<HTMLInputElement>('[data-cmdid="c"] input')!.checked).toBe(true);
  });
});
