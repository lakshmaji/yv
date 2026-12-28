// @vitest-environment jsdom
// A Discovery dialog leaves Escape to whatever is drawn over it.
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'solid-js';

vi.hoisted(() => {
  // The connect dialog waits on the other device, and here it never answers.
  (window as unknown as { go: unknown }).go = {
    main: { App: new Proxy({}, { get: (_, k) => () => (k === 'NewConnectionCode' ? Promise.resolve('ABCD2345') : new Promise(() => {})) }) },
  };
  (window as unknown as { runtime: unknown }).runtime = new Proxy({}, { get: () => () => () => {} });
});

import { noDevicesOpen, openShareWith, pinAccepted, resetShareState, setNoDevicesOpen, sharePeer } from '../../store';
import NoDevicesModal from './NoDevicesModal';
import PeerConnectModal from './PeerConnectModal';
import ShareModal from './ShareModal';

afterEach(() => {
  cleanup();
  resetShareState();
  setNoDevicesOpen(false);
  document.body.innerHTML = '';
});

const bob = { id: 'x', name: 'Bob', pinRequired: true };
const dialogs: { name: string; Dialog: Component; open: () => void; isOpen: () => boolean }[] = [
  { name: 'connect', Dialog: PeerConnectModal, open: () => openShareWith(bob), isOpen: () => !!sharePeer() },
  { name: 'share', Dialog: ShareModal, open: () => { openShareWith(bob); pinAccepted('ABCD2345'); }, isOpen: () => !!sharePeer() },
  { name: '“no devices”', Dialog: NoDevicesModal, open: () => setNoDevicesOpen(true), isOpen: noDevicesOpen },
];

describe.each(dialogs)('the $name dialog', ({ Dialog, open, isOpen }) => {
  it('closes on Escape, and only with nothing drawn over it', () => {
    open();
    render(() => <Dialog />);
    const over = document.body.appendChild(document.createElement('div'));
    over.className = 'modal-overlay';
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(isOpen()).toBe(true);
    over.remove();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(isOpen()).toBe(false);
  });
});
