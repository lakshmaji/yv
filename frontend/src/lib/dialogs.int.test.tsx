// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAppMode, type AppMode } from '../store';
import { onDialogKey } from './dialogs';

afterEach(() => {
  cleanup();
  setAppMode('commands');
  document.body.innerHTML = '';
});

describe('a dialog’s keys', () => {
  const modal = '<div class="modal-overlay"></div>';
  const cases: { name: string; mode?: AppMode; over?: string; taken?: boolean; heard: boolean }[] = [
    { name: 'reach the one on top', heard: true },
    { name: 'do not reach one with a dialog drawn over it', over: modal, heard: false },
    { name: 'do not reach one with the search over it', over: '<div id="spotlight-overlay"></div>', heard: false },
    { name: 'ignore a dialog hidden with the other tab', over: `<main id="main">${modal}</main>`, mode: 'board', heard: true },
    { name: 'do not reach one its tab is hiding', mode: 'commands', heard: false },
    { name: 'are not heard once something has taken them', taken: true, heard: false },
  ];
  it.each(cases)('$name', ({ mode = 'board', over = '', taken, heard }) => {
    setAppMode(mode);
    const handle = vi.fn();
    render(() => {
      let dialog: HTMLDivElement | undefined;
      onDialogKey(() => dialog, handle);
      return <div class="board-view"><div class="modal-overlay" ref={dialog} /></div>;
    });
    document.body.insertAdjacentHTML('beforeend', over);
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    if (taken) e.preventDefault();
    fireEvent(window, e);
    expect(handle.mock.calls.length).toBe(heard ? 1 : 0);
  });
});
