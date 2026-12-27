// @vitest-environment jsdom
// What was just added is what gets typed next, so the cursor is put in it.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import { setEditingCmd, setEnvModalOpen, setProjectEnvs, setProjects, setSelectedId } from '../store';
import GroupsPanel from './GroupsPanel';
import EditCommandModal from './modals/EditCommandModal';
import EnvironmentsModal from './modals/EnvironmentsModal';

afterEach(() => {
  cleanup();
  setEditingCmd(null);
  setEnvModalOpen(false);
});

function app() {
  setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [{ id: 'up', label: 'Up', command: 'make up', group: '', preCommands: ['a'] }] }]);
  setSelectedId('p');
  setProjectEnvs({ environments: [{ id: 'e', name: 'local', vars: [{ key: 'A', value: '1' }] }], activeId: 'e' });
  render(() => (
    <>
      <GroupsPanel onResize={() => {}} />
      <EditCommandModal />
      <EnvironmentsModal />
    </>
  ));
}

// The ✎ that opens it is behind it, so typing would go nowhere.
describe('opening a command to edit', () => {
  it('starts on its label', async () => {
    app();
    setEditingCmd('up');
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByPlaceholderText('Label'));
  });
});

describe('adding something to type into', () => {
  it.each<{ name: string; open: () => void; button: string; cursor: () => Element | undefined }>([
    { name: 'a group', open: () => {}, button: '+ Add Group', cursor: () => screen.getByPlaceholderText('Group name') },
    { name: 'a pre-hook', open: () => setEditingCmd('up'), button: '+ Add pre-hook', cursor: () => [...document.querySelectorAll('.pre-hook-input')].at(-1) },
    { name: 'a post-hook', open: () => setEditingCmd('up'), button: '+ Add post-hook', cursor: () => document.querySelector('.post-hook-input') ?? undefined },
    { name: 'a variable', open: () => setEnvModalOpen(true), button: '+ Add variable', cursor: () => [...document.querySelectorAll('.env-var-key')].at(-1) },
    { name: 'an environment', open: () => setEnvModalOpen(true), button: '+ New', cursor: () => screen.getByPlaceholderText('e.g. staging') },
  ])('$name', async ({ open, button, cursor }) => {
    app();
    open();
    fireEvent.click(screen.getByText(button));
    await Promise.resolve();
    expect(document.activeElement).toBe(cursor());
  });
});
