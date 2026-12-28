// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

const clipboard = vi.hoisted(() => {
  const state = { text: '', sent: [] as string[] };
  (window as unknown as { go: unknown }).go = {
    main: { App: { SendInput: async (_: string, text: string) => { state.sent.push(text); return 'ok'; } } },
  };
  (window as unknown as { runtime: unknown }).runtime = {
    ClipboardSetText: async (text: string) => { state.text = text; return true; },
  };
  return state;
});

import { getCmdState, updateCmdState } from '../store';
import Terminal from './Terminal';

const cmd = { id: 'c1', label: 'Serve', command: 'go run .', group: '' };
const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`);
const show = (n: number) => updateCmdState('c1', { lines: lines(n), collapsed: false });

/** The output box, 100px tall, with 20px a line: jsdom lays nothing out. */
function output(): HTMLDivElement {
  render(() => <Terminal cmd={cmd} />);
  const box = document.querySelector<HTMLDivElement>('.terminal-output')!;
  let top = 0;
  Object.defineProperties(box, {
    scrollTop: { get: () => top, set: (v: number) => { top = Math.min(v, Math.max(0, box.scrollHeight - 100)); } },
    scrollHeight: { get: () => box.querySelectorAll(':scope > div').length * 20 },
    clientHeight: { get: () => 100 },
  });
  return box;
}

const scrollTo = (box: HTMLDivElement, top: number) => {
  box.scrollTop = top;
  fireEvent.scroll(box);
};

beforeEach(() => updateCmdState('c1', { lines: [], collapsed: false }));
afterEach(cleanup);

describe('the output of a command', () => {
  it('follows new lines while its end is in view', () => {
    const box = output();
    show(10);
    expect(box.scrollTop).toBe(100);
    show(20);
    expect(box.scrollTop).toBe(300);
  });

  it('stays where the user scrolled up to, until they scroll back down', () => {
    const box = output();
    show(20);
    scrollTo(box, 40);
    show(30);
    expect(box.scrollTop).toBe(40);
    scrollTo(box, 500);
    show(40);
    expect(box.scrollTop).toBe(700);
  });

  it('copies every line, and says so', async () => {
    output();
    show(3);
    fireEvent.click(screen.getByText('Copy'));
    await vi.waitFor(() => expect(screen.getByText('Copied')).toBeTruthy());
    expect(clipboard.text).toBe('line 0\nline 1\nline 2');
  });

  it('follows again when the command is run afresh', () => {
    const box = output();
    show(20);
    scrollTo(box, 40);
    updateCmdState('c1', { lines: [] });
    show(30);
    expect(box.scrollTop).toBe(500);
  });

  // With Caps Lock on, the key comes as a capital.
  const stdin: { press: string; init: KeyboardEventInit; sent: string[] }[] = [
    { press: 'Ctrl+C', init: { key: 'c', ctrlKey: true }, sent: ['\x03'] },
    { press: 'Ctrl+C with Caps Lock on', init: { key: 'C', ctrlKey: true }, sent: ['\x03'] },
    { press: 'Ctrl+D with Caps Lock on', init: { key: 'D', ctrlKey: true }, sent: ['\x04'] },
    // Left alone: terminals copy with it.
    { press: 'Ctrl+Shift+C', init: { key: 'C', ctrlKey: true, shiftKey: true }, sent: [] },
  ];
  it.each(stdin)('$press in the input box', ({ init, sent }) => {
    clipboard.sent = [];
    render(() => <Terminal cmd={{ ...cmd, interactive: true }} />);
    fireEvent.keyDown(document.querySelector('.terminal-input-field')!, init);
    expect(clipboard.sent).toEqual(sent);
  });

  const clears: { when: string; running: boolean; collapsed: boolean }[] = [
    // Clear empties a running command's output; it does not put it away.
    { when: 'while it runs', running: true, collapsed: false },
    { when: 'once it has ended', running: false, collapsed: true },
  ];
  it.each(clears)('clears the output $when', ({ running, collapsed }) => {
    output();
    show(20);
    updateCmdState('c1', { running, stopped: true, exitCode: running ? null : -1 });
    fireEvent.click(screen.getByText('Clear'));
    const after = getCmdState('c1');
    expect([after.lines.length, after.collapsed]).toEqual([0, collapsed]);
    // A Stop still waiting for the run to end must still count.
    expect(after.stopped).toBe(running);
  });

  it('says a stopped run was stopped, not that it failed', () => {
    render(() => <Terminal cmd={cmd} />);
    updateCmdState('c1', { exitCode: -1, stopped: true });
    expect(document.querySelector('.exit-badge')?.textContent).toBe('stopped');
    updateCmdState('c1', { exitCode: null, stopped: false });
  });
});
