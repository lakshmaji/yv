// @vitest-environment jsdom
// A click does not focus a button in WebKit, so a dialog a button opens takes
// the keys itself: typing would otherwise go on into the field behind.
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Show, type Component } from 'solid-js';

vi.hoisted(() => {
  // A code that never arrives keeps the connect dialog waiting.
  (window as unknown as { go: unknown }).go = { main: { App: { NewConnectionCode: () => new Promise(() => {}) } } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import {
  noDevicesOpen, openShareWith, pinAccepted, resetShareState, setEnvModalOpen, setNoDevicesOpen,
  setPreviewingCmd, setProjectEnvs, setProjects, setSelectedId, setSettingsProjectId, sharePeer,
} from '../../store';
import DescriptionPreviewModal from './DescriptionPreviewModal';
import EnvironmentsModal from './EnvironmentsModal';
import NoDevicesModal from './NoDevicesModal';
import PeerConnectModal from './PeerConnectModal';
import ProjectSettingsModal from './ProjectSettingsModal';
import ShareModal from './ShareModal';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

const bob = { id: 'x', name: 'Bob', pinRequired: true };
// The sharing dialogs exist only while they are open, as DiscoveryPanel has them.
const Connect = () => <Show when={sharePeer()}><PeerConnectModal /></Show>;
const Share = () => <Show when={sharePeer()}><ShareModal /></Show>;
const NoDevices = () => <Show when={noDevicesOpen()}><NoDevicesModal /></Show>;

const dialogs: { name: string; Dialog: Component; open: () => void; close: () => void }[] = [
  { name: 'description', Dialog: DescriptionPreviewModal, open: () => setPreviewingCmd('up'), close: () => setPreviewingCmd(null) },
  { name: 'project settings', Dialog: ProjectSettingsModal, open: () => setSettingsProjectId('p'), close: () => setSettingsProjectId(null) },
  { name: 'environments', Dialog: EnvironmentsModal, open: () => setEnvModalOpen(true), close: () => setEnvModalOpen(false) },
  { name: 'connect', Dialog: Connect, open: () => openShareWith(bob), close: resetShareState },
  { name: 'share', Dialog: Share, open: () => { openShareWith(bob); pinAccepted('ABCD2345'); }, close: resetShareState },
  { name: 'no devices', Dialog: NoDevices, open: () => setNoDevicesOpen(true), close: () => setNoDevicesOpen(false) },
];

describe.each(dialogs)('the $name dialog', ({ Dialog, open, close }) => {
  it('takes the keys from the field behind, and gives them back', async () => {
    setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [{ id: 'up', label: 'Up', command: 'make up', group: '', description: 'Starts it.' }] }]);
    setSelectedId('p');
    setProjectEnvs({ environments: [], activeId: '' });
    const behind = document.body.appendChild(document.createElement('input'));
    render(() => <Dialog />);
    behind.focus();

    open();
    await Promise.resolve();
    expect(document.querySelector('.modal-box')?.contains(document.activeElement)).toBe(true);

    close();
    expect(document.activeElement).toBe(behind);
  });
});
