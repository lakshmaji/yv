import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { createDiscardGuard } from '../lib/discardGuard';
import { dismissNotice, notice, notify } from '../lib/notify';
import { offerFind } from '../lib/viewFind';
import { setAppMode } from '../store';
import { webKeydown } from './keys';

let saves = 0;
beforeEach(() => {
  setAppMode('board');
  saves = 0;
});
afterEach(() => {
  document.body.innerHTML = '';
  while (notice()) dismissNotice();
});

const dialog = () => {
  document.body.innerHTML = '<div class="modal-overlay"><input id="field" /><button data-save>Save</button></div>';
  document.querySelector('button')!.onclick = () => saves++;
};
const finder = () => onTestFinished(offerFind(() => true));
const unsaved = () => createRoot((dispose) => {
  createDiscardGuard(() => true, () => true);
  onTestFinished(dispose);
});

describe('webKeydown', () => {
  it.each<{ name: string; key: KeyboardEventInit; given?: () => void; taken: boolean; saved?: number }>([
    { name: 'Ctrl+S presses the dialog’s Save', key: { key: 's', ctrlKey: true }, given: dialog, taken: true, saved: 1 },
    { name: '⌘↵ does too', key: { key: 'Enter', metaKey: true }, given: dialog, taken: true, saved: 1 },
    { name: 'Ctrl+S never saves the web page', key: { key: 's', ctrlKey: true }, taken: true },
    { name: 'Ctrl+Enter with no dialog is left alone', key: { key: 'Enter', ctrlKey: true }, taken: false },
    { name: 'Ctrl+F finds on an open board', key: { key: 'f', ctrlKey: true }, given: finder, taken: true },
    { name: 'Ctrl+F is the browser’s when there is nothing to find', key: { key: 'f', ctrlKey: true }, taken: false },
    { name: 'Escape closes a message', key: { key: 'Escape' }, given: () => notify('hello'), taken: true },
    { name: 'Escape is held by an editor with unsaved changes', key: { key: 'Escape' }, given: unsaved, taken: true },
    { name: 'Escape is otherwise passed on', key: { key: 'Escape' }, taken: false },
    { name: 'an ordinary letter is left alone', key: { key: 's' }, given: dialog, taken: false },
  ])('$name', ({ key, given, taken, saved = 0 }) => {
    given?.();
    const e = new KeyboardEvent('keydown', { ...key, cancelable: true });
    webKeydown(e);
    expect(e.defaultPrevented).toBe(taken);
    expect(saves).toBe(saved);
    expect(notice()).toBeUndefined();
  });

  it('brings Tab into the dialog from the page behind it', () => {
    dialog();
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    webKeydown(e);
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('field');
  });
});
