// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepTabIn } from './keepTabIn';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const at = (id: string) => document.getElementById(id) as HTMLElement;
const focused = () => document.activeElement?.id ?? '';

const form = '<input id="page"><div id="dialog"><input type="hidden"><input id="name"><textarea id="note"></textarea><button id="save">Save</button></div>';
const question = '<input id="page"><div id="dialog"><button id="keep">Keep</button><button id="drop">Drop</button></div>';

// A field folded away in a closed <details> takes no focus; jsdom's would.
function fold(id: string | undefined) {
  if (id) at(id).focus = () => {};
}

const cases: { name: string; html: string; folded?: string; from: string; shift: boolean; to: string }[] = [
  { name: 'from the page it goes to the first field', html: form, from: 'page', shift: false, to: 'name' },
  { name: 'backwards, to the last', html: form, from: 'page', shift: true, to: 'note' },
  { name: 'a dialog with no fields gives its first button', html: question, from: 'page', shift: false, to: 'keep' },
  { name: 'and backwards its last', html: question, from: 'page', shift: true, to: 'drop' },
  // On macOS the webview would not Tab from one button to the next itself.
  { name: 'its buttons are gone round', html: question, from: 'keep', shift: false, to: 'drop' },
  { name: 'past the last one to the first', html: question, from: 'drop', shift: false, to: 'keep' },
  { name: 'and backwards past the first', html: question, from: 'keep', shift: true, to: 'drop' },
  // A description's preview: its links are stops too.
  { name: 'it passes a field that will not take it', html: form, folded: 'note', from: 'page', shift: true, to: 'name' },
  { name: 'and a button that will not', html: question, folded: 'keep', from: 'page', shift: false, to: 'drop' },
  { name: 'a link among the buttons is a stop', html: '<div id="dialog"><a id="docs" href="https://example.com">docs</a><button id="ok">Close</button></div>', from: 'ok', shift: false, to: 'docs' },
];

describe('Tab with a dialog in front', () => {
  it.each(cases)('$name', ({ html, folded, from, shift, to }) => {
    document.body.innerHTML = html;
    at(from).focus();
    fold(folded);
    const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, cancelable: true });
    keepTabIn(at('dialog'), e);
    expect([focused(), e.defaultPrevented]).toEqual([to, true]);
  });

  // jsdom moves no focus on Tab, so the webview's move is made by hand.
  it.each<{ name: string; from: string; shift: boolean; moves: string; ends: string; folded?: string }>([
    { name: 'leaves a move inside the dialog alone', from: 'note', shift: false, moves: 'save', ends: 'save' },
    { name: 'brings a move out of it back round', from: 'note', shift: false, moves: 'page', ends: 'name' },
    // The component editor ends in a folded field.
    { name: 'back round past a field that takes no focus', from: 'name', shift: true, moves: 'page', ends: 'name', folded: 'note' },
  ])('$name', ({ from, shift, moves, ends, folded }) => {
    vi.useFakeTimers();
    document.body.innerHTML = form;
    at(from).focus();
    fold(folded);
    const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, cancelable: true });
    keepTabIn(at('dialog'), e);
    at(moves).focus();
    vi.runAllTimers();
    expect([focused(), e.defaultPrevented]).toEqual([ends, false]);
  });
});
