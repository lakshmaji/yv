// @vitest-environment jsdom
// ⌘↵ and ⌘S press the Save of the editor in front, and nothing else: the real
// editors and the app's key handler, only Go faked.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => {
  const made: string[] = [];
  (window as unknown as { go: unknown }).go = {
    main: {
      App: new Proxy({}, {
        get: (_, name: string) => async () => {
          made.push(name);
          if (name === 'GetEnvironments') return { environments: [], activeId: '' };
          return name.startsWith('Get') ? {} : name.startsWith('Load') ? [] : 'ok';
        },
      }),
    },
  };
  (window as unknown as { runtime: unknown }).runtime = new Proxy({}, { get: () => () => () => {} });
  return made;
});

import {
  setEditingCmd, setEnvModalOpen, setIncomingShare, setProjectEnvs, setProjects, setSelectedId,
  setSettingsProjectId,
} from '../../store';
import { appKeydown } from '../../lib/appKeys';
import EditCommandModal from './EditCommandModal';
import EnvironmentsModal from './EnvironmentsModal';
import ProjectSettingsModal from './ProjectSettingsModal';

beforeEach(() => {
  document.addEventListener('keydown', appKeydown);
  setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [{ id: 'up', label: 'Up', command: 'make up', group: '' }] }]);
  setSelectedId('p');
  setProjectEnvs({ environments: [{ id: 'e', name: 'local', vars: [] }], activeId: 'e' });
  calls.length = 0;
});
afterEach(() => {
  cleanup();
  document.removeEventListener('keydown', appKeydown);
  setEditingCmd(null);
  setEnvModalOpen(false);
  setSettingsProjectId(null);
  setIncomingShare(null);
});

const saves = () => calls.filter((c) => /^(Save|Update)/.test(c));
const press = (key: string, mods: KeyboardEventInit) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...mods });

const editors: { name: string; open: () => void; saved: string }[] = [
  { name: 'the command editor', open: () => { setEditingCmd('up'); render(() => <EditCommandModal />); }, saved: 'SaveProjects' },
  { name: 'the environments', open: () => { setEnvModalOpen(true); render(() => <EnvironmentsModal />); }, saved: 'SaveEnvironments' },
  { name: 'project settings', open: () => { render(() => <ProjectSettingsModal />); setSettingsProjectId('p'); }, saved: 'UpdateProject' },
];
const chords: { keys: string; key: string; mods: KeyboardEventInit }[] = [
  { keys: '⌘↵', key: 'Enter', mods: { metaKey: true } },
  { keys: '⌘S', key: 's', mods: { metaKey: true } },
  { keys: 'Ctrl+S', key: 's', mods: { ctrlKey: true } },
];

describe.each(editors)('$name', ({ open, saved }) => {
  it.each(chords)('saves on $keys', async ({ key, mods }) => {
    open();
    expect(press(key, mods)).toBe(false);
    await Promise.resolve();
    expect(saves()).toEqual([saved]);
  });
});

describe('keys that save nothing', () => {
  const others: { name: string; key: string; mods: KeyboardEventInit; before?: () => void }[] = [
    { name: 'Enter alone', key: 'Enter', mods: {} },
    { name: '⌘⇧S', key: 's', mods: { metaKey: true, shiftKey: true } },
    { name: 'a held ⌘S, after its first', key: 's', mods: { metaKey: true, repeat: true } },
    {
      name: "⌘↵ under a device's offer", key: 'Enter', mods: { metaKey: true },
      before: () => setIncomingShare({ transferId: 't', fromName: 'Bob', scope: 'app', projectCount: 1 }),
    },
  ];
  it.each(others)('$name', async ({ key, mods, before }) => {
    setEditingCmd('up');
    render(() => <EditCommandModal />);
    before?.();
    press(key, mods);
    await Promise.resolve();
    expect(saves()).toEqual([]);
  });

  it('is left alone with no dialog open', () => {
    expect(press('s', { metaKey: true })).toBe(true);
    expect(screen.queryByText('Save')).toBeNull();
  });
});
