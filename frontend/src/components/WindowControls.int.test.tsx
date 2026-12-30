// The Linux title bar's buttons and menu, with the store real and Wails faked.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const runtime = {
  WindowMinimise: vi.fn(), WindowToggleMaximise: vi.fn(), Quit: vi.fn(), BrowserOpenURL: vi.fn(),
  EventsOn: vi.fn(() => () => {}),
};
const go = { CheckForUpdates: vi.fn(async () => {}) };
let WindowControls: typeof import('./WindowControls').default;
let store: typeof import('../store');
let appKeydown: typeof import('../lib/appKeys').appKeydown;

beforeAll(async () => {
  // wails.ts reads these as it loads.
  Object.assign(window, { runtime, go: { main: { App: go } } });
  WindowControls = (await import('./WindowControls')).default;
  store = await import('../store');
  appKeydown = (await import('../lib/appKeys')).appKeydown;
});
beforeEach(() => {
  vi.clearAllMocks();
  render(() => <WindowControls />);
});
afterEach(() => {
  cleanup();
  store.setSettingsModalOpen(false);
  store.setShortcutsModalOpen(false);
  store.setScanModalOpen(false);
  store.setUpdateModalOpen(false);
  store.setAboutModalOpen(false);
  store.setActiveView('commands');
});

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('window buttons', () => {
  it.each([
    { name: 'Minimize', call: 'WindowMinimise' as const },
    { name: 'Maximize', call: 'WindowToggleMaximise' as const },
    { name: 'Close', call: 'Quit' as const },
  ])('$name calls $call', ({ name, call }) => {
    press(name);
    expect(runtime[call]).toHaveBeenCalledOnce();
  });

  it('Settings opens the settings', () => {
    press('Settings');
    expect(store.settingsModalOpen()).toBe(true);
  });
});

describe('the menu', () => {
  const repo = 'https://github.com/lakshmaji/yv';
  it.each([
    { entry: 'Dashboard', done: () => expect(store.activeView()).toBe('dashboard') },
    { entry: 'Scan for yv.yaml…', done: () => expect(store.scanModalOpen()).toBe(true) },
    { entry: 'Keyboard Shortcuts', done: () => expect(store.shortcutsModalOpen()).toBe(true) },
    { entry: 'Check for Updates…', done: () => { expect(store.updateModalOpen()).toBe(true); expect(go.CheckForUpdates).toHaveBeenCalledOnce(); } },
    { entry: 'About yv', done: () => expect(store.aboutModalOpen()).toBe(true) },
    { entry: 'yv on GitHub', done: () => expect(runtime.BrowserOpenURL).toHaveBeenCalledWith(repo) },
    { entry: 'Report an Issue…', done: () => expect(runtime.BrowserOpenURL).toHaveBeenCalledWith(`${repo}/issues`) },
  ])('$entry runs and closes the menu', ({ entry, done }) => {
    press('Help');
    fireEvent.click(screen.getByRole('menuitem', { name: entry }));
    done();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it.each([
    { name: 'Escape', close: () => fireEvent.keyDown(document.body, { key: 'Escape' }) },
    { name: 'a press outside', close: () => fireEvent.pointerDown(document.body) },
  ])('closes on $name', ({ close }) => {
    press('Help');
    close();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('the keys the native menu had', () => {
  it.each([
    { name: 'Ctrl+, opens Settings', init: { key: ',', ctrlKey: true }, open: () => store.settingsModalOpen() },
    { name: 'Ctrl+Shift+D opens the dashboard', init: { key: 'D', ctrlKey: true, shiftKey: true }, open: () => store.activeView() === 'dashboard' },
    { name: 'Ctrl+/ lists the shortcuts', init: { key: '/', ctrlKey: true }, open: () => store.shortcutsModalOpen() },
  ])('$name', ({ init, open }) => {
    const e = new KeyboardEvent('keydown', { ...init, cancelable: true });
    appKeydown(e);
    expect(open()).toBe(true);
    expect(e.defaultPrevented).toBe(true);
  });
});

describe('double-clicking a header', () => {
  it.each([
    { name: 'its bare surface maximizes', pick: 'header', times: 1 },
    { name: 'something in it does not', pick: 'child', times: 0 },
  ])('$name', ({ pick, times }) => {
    const header = document.body.appendChild(document.createElement('div'));
    header.id = 'project-header';
    const child = header.appendChild(document.createElement('span'));
    fireEvent.dblClick(pick === 'header' ? header : child);
    expect(runtime.WindowToggleMaximise).toHaveBeenCalledTimes(times);
    header.remove();
  });
});
