// @vitest-environment jsdom
// The whole app, with Go faked, for what only its wiring of events does.
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const events = vi.hoisted(() => {
  const w = window as unknown as { go: unknown; runtime: unknown; matchMedia: unknown };
  const on = new Map<string, () => void>();
  const answer = (name: string) => (name === 'GetSettings' ? {} : /^(Load|List|Get|Pick)/.test(name) ? [] : '');
  w.go = { main: { App: new Proxy({}, { get: (_, k) => async () => answer(String(k)) }) } };
  w.runtime = new Proxy({}, {
    get: (_, k) => (k === 'EventsOn'
      ? (name: string, f: () => void) => { on.set(name, f); return () => on.delete(name); }
      : () => () => {}),
  });
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  return on;
});

import App from './App';
import {
  appSettings, editingCmd, scanModalOpen, setAppSettings, setEditingCmd, setScanModalOpen, setSettingsModalOpen,
  settingsModalOpen,
} from './store';

beforeEach(async () => {
  render(() => <App />);
  await vi.waitFor(() => expect(events.has('open-settings')).toBe(true));
});
afterEach(() => {
  cleanup();
  setEditingCmd(null);
  setScanModalOpen(false);
  setSettingsModalOpen(false);
});

describe('the status bar', () => {
  it.each([
    { name: 'is shown unless the settings hide it', hidden: false },
    { name: 'goes, and its row with it, when they do', hidden: true },
  ])('$name', async ({ hidden }) => {
    // After the settings have loaded, which replaces them whole.
    await new Promise((resolve) => setTimeout(resolve));
    setAppSettings({ ...appSettings(), statusBarHidden: hidden });
    expect(!!document.querySelector('#status-bar')).toBe(!hidden);
    expect(document.body.classList.contains('no-status-bar')).toBe(hidden);
  });
});

// Drawn over an editor, Escape then asked about discarding in the one under it.
describe('a dialog asked for from the menu', () => {
  const items = [
    { event: 'open-settings', open: settingsModalOpen },
    { event: 'open-scan', open: scanModalOpen },
  ];
  it.each(items)('$event opens with nothing in the way', ({ event, open }) => {
    events.get(event)!();
    expect(open()).toBe(true);
  });
  it.each(items)('$event leaves an editor alone', ({ event, open }) => {
    setEditingCmd('up');
    events.get(event)!();
    expect([open(), editingCmd()]).toEqual([false, 'up']);
  });
});
