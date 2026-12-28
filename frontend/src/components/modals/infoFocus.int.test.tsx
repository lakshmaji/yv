// @vitest-environment jsdom
// Keyboard Shortcuts, About and the update dialog open over whatever is up, by
// the menu or on their own, so what is typed must stop reaching it.
import { cleanup, render, screen } from '@solidjs/testing-library';
import { Show } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const w = window as unknown as { go: unknown; runtime: unknown };
  w.go = { main: { App: new Proxy({}, { get: () => async () => '' }) } };
  w.runtime = new Proxy({}, { get: () => () => () => {} });
});

import {
  incomingConnect, incomingShare, setAboutModalOpen, setIncomingConnect, setIncomingShare, setShortcutsModalOpen,
  setIncomingError, setIncomingResult, setScanModalOpen, setSettingsModalOpen, setUpdateModalOpen,
} from '../../store';
import AboutModal from './AboutModal';
import IncomingConnectModal from './IncomingConnectModal';
import IncomingShareModal from './IncomingShareModal';
import KeyboardShortcutsModal from './KeyboardShortcutsModal';
import ScanModal from './ScanModal';
import SettingsModal from './SettingsModal';
import UpdateModal from './UpdateModal';

afterEach(() => {
  cleanup();
  setShortcutsModalOpen(false);
  setAboutModalOpen(false);
  setUpdateModalOpen(false);
  setSettingsModalOpen(false);
  setScanModalOpen(false);
  setIncomingShare(null);
  setIncomingConnect(null);
  setIncomingResult(null);
  setIncomingError(null);
});

const dialogs = [
  { name: 'the keyboard shortcuts', Dialog: KeyboardShortcutsModal, open: setShortcutsModalOpen },
  { name: 'About', Dialog: AboutModal, open: setAboutModalOpen },
  { name: 'the update dialog', Dialog: UpdateModal, open: setUpdateModalOpen },
];

describe('a dialog that only tells', () => {
  it.each(dialogs)('takes the focus while $name is open, and gives it back', async ({ Dialog, open }) => {
    render(() => <><input aria-label="behind" /><Dialog /></>);
    const behind = screen.getByLabelText('behind');
    behind.focus();
    open(true);
    await Promise.resolve();
    expect(document.activeElement?.getAttribute('title')).toBe('Close');
    open(false);
    expect(document.activeElement).toBe(behind);
  });

  // The app draws these in the order Shortcuts, About, update: one opened
  // second can be the one underneath.
  const Stack = () => (
    <>
      <div class="modal-overlay"><textarea aria-label="behind" /></div>
      <KeyboardShortcutsModal />
      <AboutModal />
      <UpdateModal />
    </>
  );
  const focusedIn = () => document.activeElement?.closest('.modal-overlay')?.querySelector('.kb-title, .modal-title')?.textContent;
  const orders = [
    { name: 'the shortcuts under About', first: setAboutModalOpen, then: setShortcutsModalOpen, front: /About/, back: /Keyboard/ },
    { name: 'About under the update', first: setUpdateModalOpen, then: setAboutModalOpen, front: /[Uu]pdate/, back: /About/ },
    { name: 'the update over About', first: setAboutModalOpen, then: setUpdateModalOpen, front: /[Uu]pdate/, back: /About/ },
  ];
  it.each(orders)('keeps the focus on the one on top, with $name', async ({ first, then, front, back }) => {
    render(() => <Stack />);
    screen.getByLabelText('behind').focus();
    first(true);
    await Promise.resolve();
    then(true);
    await Promise.resolve();
    expect(focusedIn()).toMatch(front);
    // Escape closes the front one (appKeys); the focus goes to the other, not
    // to the field behind both.
    const [closeFront, closeBack] = first === setUpdateModalOpen || then === setUpdateModalOpen
      ? [setUpdateModalOpen, setAboutModalOpen]
      : [setAboutModalOpen, setShortcutsModalOpen];
    closeFront(false);
    expect(focusedIn()).toMatch(back);
    closeBack(false);
    expect(document.activeElement).toBe(screen.getByLabelText('behind'));
  });

  // WebKit leaves nothing focused after a click on a button or a canvas, and a
  // field given the focus then would take the keys meant for its dialog.
  it('leaves nothing focused where nothing was, over a dialog', async () => {
    render(() => <Stack />);
    setAboutModalOpen(true);
    await Promise.resolve();
    setAboutModalOpen(false);
    expect(document.activeElement).toBe(document.body);
  });

  it.each(dialogs)('leaves the focus on the search or message over $name', async ({ Dialog, open }) => {
    render(() => <><Dialog /><div id="spotlight-overlay"><input aria-label="search" /></div></>);
    const search = screen.getByLabelText('search');
    search.focus();
    open(true);
    await Promise.resolve();
    expect(document.activeElement).toBe(search);
    open(false);
    expect(document.activeElement).toBe(search);
  });
});

// A device's prompt arrives on its own. Focusing under the search or a message,
// it took Return for Decline, or the typing for its code.
const prompts = [
  {
    name: 'a share offer', control: 'BUTTON Decline',
    Prompt: () => <Show when={incomingShare()?.transferId} keyed><IncomingShareModal /></Show>,
    show: () => setIncomingShare({ transferId: 't', fromName: 'Bob', scope: 'app', projectCount: 1 }),
    hide: () => setIncomingShare(null),
  },
  {
    name: 'a connect request', control: 'INPUT ',
    Prompt: () => <Show when={incomingConnect()?.requestId} keyed><IncomingConnectModal /></Show>,
    show: () => setIncomingConnect({ requestId: 'r', peerId: 'p', fromName: 'Bob' }),
    hide: () => setIncomingConnect(null),
  },
];
const focused = () => `${document.activeElement?.tagName} ${document.activeElement?.textContent?.trim()}`;

describe('a device\u2019s prompt', () => {
  it.each(prompts)('takes the focus for $name, and gives it back', async ({ Prompt, show, hide, control }) => {
    render(() => <><input aria-label="behind" /><Prompt /></>);
    const behind = screen.getByLabelText('behind');
    behind.focus();
    show();
    await Promise.resolve();
    expect(focused()).toBe(control);
    hide();
    expect(document.activeElement).toBe(behind);
  });

  it.each(prompts)('leaves it on the search over $name', async ({ Prompt, show, hide }) => {
    render(() => <><Prompt /><div id="spotlight-overlay"><input aria-label="search" /></div></>);
    const search = screen.getByLabelText('search');
    search.focus();
    show();
    await Promise.resolve();
    expect(document.activeElement).toBe(search);
    hide();
    expect(document.activeElement).toBe(search);
  });

  // The outcome takes the buttons' place with the prompt still open.
  it.each([
    { name: 'the result', outcome: () => setIncomingResult('Imported 1 project'), button: 'Done' },
    { name: 'the error', outcome: () => setIncomingError('connection reset'), button: 'Close' },
  ])('keeps the focus off the field behind while $name shows', async ({ outcome, button }) => {
    const [share] = prompts;
    render(() => <><input aria-label="behind" /><share.Prompt /></>);
    const behind = screen.getByLabelText('behind');
    behind.focus();
    share.show();
    await Promise.resolve();
    outcome();
    expect(screen.getByRole('button', { name: button })).toBeTruthy();
    expect(document.activeElement).not.toBe(behind);
    share.hide();
    expect(document.activeElement).toBe(behind);
  });
});

// The menu opens Settings over whatever is in use, and a background scan opens
// the import dialog on its own: typing must stop reaching the field behind.
describe('the settings and scan dialogs', () => {
  it.each([
    { name: 'settings', Dialog: SettingsModal, open: setSettingsModalOpen, box: '.settings-modal' },
    { name: 'a scan', Dialog: ScanModal, open: setScanModalOpen, box: '.scan-modal' },
  ])('$name takes the focus, and gives it back', async ({ Dialog, open, box }) => {
    render(() => <><input aria-label="behind" /><Dialog /></>);
    const behind = screen.getByLabelText('behind');
    behind.focus();
    open(true);
    await Promise.resolve();
    expect(document.activeElement).toBe(document.querySelector(box));
    open(false);
    expect(document.activeElement).toBe(behind);
  });
});
