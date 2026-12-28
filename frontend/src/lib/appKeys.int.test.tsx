// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import {
  appMode, editingCmd, maximizedCmd, setAppMode, setEditingCmd, setMaximizedCmd,
  setSearchQuery, setSidebarCollapsed, setSpotlightOpen, sidebarCollapsed, spotlightOpen, searchQuery,
  setIncomingShare, aboutModalOpen, setAboutModalOpen, setUpdateModalOpen, updateModalOpen,
  setEditingShortcut, setEnvModalOpen, setPreviewingCmd, setScanModalOpen, setSettingsModalOpen, setSettingsProjectId,
  setActiveView, activeView,
} from '../store';
import { anyModalOpen, appKeydown, dialogHeld, openDashboard } from './appKeys';
import { dismissNotice, notice, notify } from './notify';
import { offerFind } from './viewFind';

function press(key: string, mods: KeyboardEventInit = { metaKey: true }) {
  const e = new KeyboardEvent('keydown', { key, cancelable: true, ...mods });
  appKeydown(e);
  return e;
}

beforeEach(() => {
  document.body.innerHTML = '';
  while (notice()) dismissNotice();
  setAppMode('commands');
  setActiveView('commands');
  setEditingCmd(null);
  setMaximizedCmd(null);
  setSidebarCollapsed(false);
  setSpotlightOpen(false);
  setSearchQuery('');
  setIncomingShare(null);
  setAboutModalOpen(false);
  setUpdateModalOpen(false);
  setPreviewingCmd(null);
  setEditingShortcut(null);
  setSettingsProjectId(null);
  setEnvModalOpen(false);
  setSettingsModalOpen(false);
  setScanModalOpen(false);
});

const dialog = '<div class="modal-overlay"></div>';
const onTheBoard = `<div class="board-view">${dialog}</div>`;
const behindTheBoard = `<main id="main">${dialog}</main>`;

const cases: { name: string; before?: () => void; dom?: string; key: string; mods?: KeyboardEventInit; want: () => unknown; is: unknown }[] = [
  { name: '⌘K does not open the search over a dialog', dom: dialog, key: 'k', want: spotlightOpen, is: false },
  { name: '⌘K ignores a dialog left open on the hidden board', dom: onTheBoard, key: 'k', want: spotlightOpen, is: true },
  { name: '⌘K does not open over a dialog on the board', before: () => setAppMode('board'), dom: onTheBoard, key: 'k', want: spotlightOpen, is: false },
  // Picking a result leaves the Discovery view, which unmounts its dialog.
  { name: '⌘K does not open while a Discovery dialog waits behind the board', before: () => setAppMode('board'), dom: behindTheBoard, key: 'k', want: spotlightOpen, is: false },
  {
    name: 'Escape closes a message first', before: () => { setEditingCmd('c1'); notify('saved'); },
    key: 'Escape', mods: {}, want: () => [notice(), editingCmd()].join(), is: ',c1',
  },
  {
    name: 'Escape on the Board tab leaves a terminal maximized behind it', before: () => { setAppMode('board'); setMaximizedCmd('c1'); },
    key: 'Escape', mods: {}, want: maximizedCmd, is: 'c1',
  },
  {
    name: 'Escape on the dashboard leaves a terminal maximized behind it',
    before: () => { setActiveView('dashboard'); setMaximizedCmd('c1'); },
    key: 'Escape', mods: {}, want: maximizedCmd, is: 'c1',
  },
  {
    name: 'Escape in the search leaves what is under it', before: () => { setSpotlightOpen(true); setEditingCmd('c1'); },
    key: 'Escape', mods: {}, want: editingCmd, is: 'c1',
  },
  {
    name: 'Escape in the search leaves a maximized terminal', before: () => { setSpotlightOpen(true); setMaximizedCmd('c1'); },
    key: 'Escape', mods: {}, want: maximizedCmd, is: 'c1',
  },
  {
    name: 'Escape on a device\'s offer keeps the form behind it', before: () => {
      setEditingCmd('c1');
      setIncomingShare({ transferId: 't', fromName: 'Bob', scope: 'app', projectCount: 1 });
    },
    key: 'Escape', mods: {}, want: editingCmd, is: 'c1',
  },
  // These only tell, and are drawn over whatever was open.
  {
    name: 'Escape closes About and leaves the editor under it', before: () => { setEditingCmd('c1'); setAboutModalOpen(true); },
    key: 'Escape', mods: {}, want: () => [aboutModalOpen(), editingCmd()].join(), is: 'false,c1',
  },
  {
    name: 'Escape closes the update dialog, then About under it',
    before: () => { setAboutModalOpen(true); setUpdateModalOpen(true); },
    key: 'Escape', mods: {}, want: () => [updateModalOpen(), aboutModalOpen()].join(), is: 'false,true',
  },
  { name: '⌘2 opens the board', key: '2', want: appMode, is: 'board' },
  { name: '⌘1 returns to the commands', before: () => setAppMode('board'), key: '1', want: appMode, is: 'commands' },
  { name: 'Ctrl+2 opens the board too', key: '2', mods: { ctrlKey: true }, want: appMode, is: 'board' },
  { name: '⌘K opens the search', key: 'k', want: spotlightOpen, is: true },
  { name: '⌘F opens the search empty', before: () => setSearchQuery('old'), key: 'f', want: searchQuery, is: '' },
  { name: '⌘B folds the sidebar away', key: 'b', want: sidebarCollapsed, is: true },
  { name: '⌘B leaves the sidebar under a dialog', dom: dialog, key: 'b', want: sidebarCollapsed, is: false },
  // Caps Lock gives the letter of a shortcut in capitals.
  { name: '⌘K opens the search with Caps Lock on', key: 'K', want: spotlightOpen, is: true },
  { name: '⌘F too', key: 'F', want: spotlightOpen, is: true },
  { name: '⌘B folds the sidebar with Caps Lock on', key: 'B', want: sidebarCollapsed, is: true },
  { name: '⌘⇧K is another key', key: 'K', mods: { metaKey: true, shiftKey: true }, want: spotlightOpen, is: false },
  { name: '⌘B on the board leaves the runner\'s sidebar', before: () => setAppMode('board'), key: 'b', want: sidebarCollapsed, is: false },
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
  it.each(cases)('$name', ({ before, dom, key, mods, want, is }) => {
    document.body.innerHTML = dom ?? '';
    before?.();
    press(key, mods);
    expect(want()).toBe(is);
  });

  // The search's own input closes it and marks the key answered before the
  // app's handler sees it.
  it.each([
    { name: 'a dialog', overlay: '<div class="modal-overlay"><input id="field"></div>' },
    { name: 'the search', overlay: '<div id="spotlight-overlay"><input id="field"></div>', before: () => setSpotlightOpen(true) },
  ])('keeps Tab in $name, away from the page behind it', ({ overlay, before }) => {
    before?.();
    document.body.innerHTML = `<input id="behind">${overlay}`;
    document.getElementById('behind')!.focus();
    expect(press('Tab', {}).defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('field');
    document.body.innerHTML = '';
  });

  // Focus left underneath by a dialog drawn over it must not take the keys.
  const under = '<div class="modal-overlay"><input id="under"><button data-save id="under-save"></button></div>';
  it.each([
    { name: 'the search', over: '<div id="spotlight-overlay"><input id="field"></div>' },
    { name: 'a dialog drawn over it', over: '<div class="modal-overlay"><input id="field"></div>' },
  ])('moves Tab from a dialog under $name into it', ({ over }) => {
    document.body.innerHTML = under + over;
    document.getElementById('under')!.focus();
    press('Tab', {});
    expect(document.activeElement?.id).toBe('field');
    document.body.innerHTML = '';
  });

  it('saves the dialog on top with ⌘S, not the one holding the focus under it', () => {
    document.body.innerHTML = `${under}<div class="modal-overlay"><button data-save id="over-save"></button></div>`;
    const pressed: string[] = [];
    for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => pressed.push(b.id));
    document.getElementById('under')!.focus();
    press('s');
    expect(pressed).toEqual(['over-save']);
    document.body.innerHTML = '';
  });

  // Its find box would open underneath the search and take the typing.
  it('does not ask the view behind the search to find', () => {
    const find = vi.fn(() => true);
    const withdraw = offerFind(find);
    setSpotlightOpen(true);
    press('f');
    expect([find.mock.calls.length, spotlightOpen()]).toEqual([0, true]);
    withdraw();
  });

  it('still finds on the board while a Discovery dialog waits behind it', () => {
    const find = vi.fn(() => true);
    const withdraw = offerFind(find);
    setAppMode('board');
    document.body.innerHTML = behindTheBoard;
    press('f');
    expect(find.mock.calls.length).toBe(1);
    withdraw();
  });

  it('leaves Tab to the page when nothing is over it', () => {
    expect(press('Tab', {}).defaultPrevented).toBe(false);
  });

  // The board behind goes up a level on an Escape nobody answered.
  it.each([
    { name: 'a command editor', open: () => setEditingCmd('c1') },
    { name: 'a description', open: () => setPreviewingCmd('c1') },
    { name: 'a shortcut', open: () => setEditingShortcut('s1') },
    { name: 'project settings', open: () => setSettingsProjectId('p1') },
    { name: 'environments', open: () => setEnvModalOpen(true) },
    { name: 'settings', open: () => setSettingsModalOpen(true) },
    { name: 'a scan', open: () => setScanModalOpen(true) },
    { name: 'a maximized terminal', open: () => setMaximizedCmd('c1') },
  ])('answers the Escape that closes $name', ({ open }) => {
    open();
    expect(press('Escape', {}).defaultPrevented).toBe(true);
    expect(press('Escape', {}).defaultPrevented).toBe(false);
  });

  it('leaves an Escape the search already answered', () => {
    setEditingCmd('c1');
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    e.preventDefault();
    appKeydown(e);
    expect(editingCmd()).toBe('c1');
  });
});

// What the background scan asks before it opens its dialog unprompted: it must
// not land on a dialog it has no signal for, such as a share's connect code.
describe('whether anything is stacked over the app', () => {
  it.each([
    { name: 'nothing is', dom: '', mode: 'commands' as const, search: false, is: false },
    { name: 'a share or discovery dialog is', dom: dialog, mode: 'commands' as const, search: false, is: true },
    { name: 'a dialog on the board being shown is', dom: onTheBoard, mode: 'board' as const, search: false, is: true },
    { name: 'a dialog on the hidden board is not', dom: onTheBoard, mode: 'commands' as const, search: false, is: false },
    { name: 'a Discovery dialog behind the Board tab is not', dom: behindTheBoard, mode: 'board' as const, search: false, is: false },
    { name: 'a Discovery dialog on the Commands tab is', dom: behindTheBoard, mode: 'commands' as const, search: false, is: true },
    { name: 'the ⌘K search is', dom: '', mode: 'commands' as const, search: true, is: true },
  ])('$name', ({ dom, mode, search, is }) => {
    document.body.innerHTML = dom;
    setAppMode(mode);
    setSpotlightOpen(search);
    expect(anyModalOpen()).toBe(is);
  });
});

// The scan opens unprompted, so it waits for a dialog on either tab: it would
// be over it on the next switch.
describe('what holds back the background scan', () => {
  it.each([
    { name: 'nothing', dom: '', mode: 'commands' as const, is: false },
    { name: 'a Discovery dialog behind the Board tab', dom: behindTheBoard, mode: 'board' as const, is: true },
    { name: 'a dialog on the hidden board', dom: onTheBoard, mode: 'commands' as const, is: true },
    { name: 'a dialog in view', dom: dialog, mode: 'commands' as const, is: true },
  ])('$name: $is', ({ dom, mode, is }) => {
    document.body.innerHTML = dom;
    setAppMode(mode);
    expect(dialogHeld()).toBe(is);
  });
});

describe('⌘D, which the app menu sends', () => {
  // Leaving a view unmounts it, and a discovery dialog holds the files picked
  // to share.
  const cases: { name: string; before?: () => void; dom?: string; want: string }[] = [
    { name: 'shows the dashboard', want: 'commands dashboard' },
    { name: 'shows it from the board', before: () => setAppMode('board'), want: 'commands dashboard' },
    { name: 'leaves a dialog of the view in place', dom: behindTheBoard, want: 'commands discovery' },
    { name: 'even one waiting behind the board', before: () => setAppMode('board'), dom: behindTheBoard, want: 'board discovery' },
    { name: 'moves nothing under an editor', before: () => setEditingCmd('c1'), want: 'commands discovery' },
  ];
  it.each(cases)('$name', ({ before, dom, want }) => {
    setActiveView('discovery');
    before?.();
    document.body.innerHTML = dom ?? '';
    openDashboard();
    expect(`${appMode()} ${activeView()}`).toBe(want);
  });
});
