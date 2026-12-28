// @vitest-environment jsdom
// Escape and a click outside an editor used to drop what had been typed.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import {
  editingCmd, envModalOpen, projects, setEditingCmd, setEnvModalOpen, setProjectEnvs, setProjects, setSelectedId,
  setSettingsModalOpen, settingsModalOpen, setSettingsProjectId, settingsProjectId, setShortcutsModalOpen, shortcutsModalOpen,
} from '../../store';
import { appKeydown } from '../../lib/appKeys';
import EditCommandModal from './EditCommandModal';
import EnvironmentsModal from './EnvironmentsModal';
import KeyboardShortcutsModal from './KeyboardShortcutsModal';
import ProjectSettingsModal from './ProjectSettingsModal';
import SettingsModal from './SettingsModal';

beforeEach(() => {
  document.addEventListener('keydown', appKeydown);
  setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [{ id: 'up', label: 'Up', command: 'make up', group: '' }] }]);
  setSelectedId('p');
});

afterEach(() => {
  cleanup();
  document.removeEventListener('keydown', appKeydown);
  setEditingCmd(null);
  setEnvModalOpen(false);
  setSettingsModalOpen(false);
  setSettingsProjectId(null);
  setShortcutsModalOpen(false);
});

const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
const outside = () => fireEvent.click(document.querySelector('.modal-overlay')!);
const asked = () => screen.queryByRole('alertdialog', { name: 'Discard changes?' });

describe('the command editor', () => {
  const open = () => {
    setEditingCmd('up');
    render(() => <EditCommandModal />);
  };
  const type = (text: string) => fireEvent.input(screen.getByPlaceholderText('shell command…', { exact: true }), { target: { value: text } });

  const closers = [
    { name: 'Escape', close: escape },
    { name: 'a click outside', close: outside },
  ];

  it.each(closers)('closes on $name when nothing was changed', ({ close }) => {
    open();
    close();
    expect(editingCmd()).toBeNull();
  });

  it.each(closers)('asks before $name drops a change', ({ close }) => {
    open();
    type('make up -j8');
    close();
    expect(editingCmd()).toBe('up');
    expect(asked()).not.toBeNull();
  });

  it('keeps the change on Escape again, then discards it when told to', async () => {
    open();
    type('make up -j8');
    escape();
    await Promise.resolve();
    expect(document.activeElement?.textContent?.trim()).toBe('Keep editing');
    escape();
    expect(asked()).toBeNull();
    expect((screen.getByDisplayValue('make up -j8') as HTMLInputElement).value).toBe('make up -j8');

    outside();
    fireEvent.click(screen.getByText('Discard'));
    expect(editingCmd()).toBeNull();
    expect(projects[0].commands[0].command).toBe('make up');
  });

  // Opened over the editor from the menu, to look a key up.
  it('is left alone by the Escape that closes the shortcuts over it', () => {
    setEditingCmd('up');
    render(() => <><EditCommandModal /><KeyboardShortcutsModal /></>);
    type('make up -j8');
    setShortcutsModalOpen(true);
    escape();
    expect([shortcutsModalOpen(), editingCmd(), asked()]).toEqual([false, 'up', null]);
  });

  it('closes at once on Cancel', () => {
    open();
    type('make up -j8');
    fireEvent.click(screen.getByText('Cancel'));
    expect(editingCmd()).toBeNull();
  });
});

// Escape closes an editor without going through its own close, and the delete
// it was asking about was still asked of the next one opened.
describe('a delete question left open', () => {
  const cases = [
    { what: 'command', ask: 'Delete Command', dialog: () => <EditCommandModal />, open: setEditingCmd, first: 'up', then: 'down' },
    { what: 'project', ask: 'Delete Project', dialog: () => <ProjectSettingsModal />, open: setSettingsProjectId, first: 'p', then: 'q' },
  ];
  it.each(cases)('by Escape does not wait for the next $what', ({ ask, dialog, open, first, then }) => {
    const commands = [{ id: 'up', label: 'Up', command: 'make up', group: '' }, { id: 'down', label: 'Down', command: 'make down', group: '' }];
    setProjects([
      { id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands },
      { id: 'q', name: 'blog', workingDir: '/blog', groups: [], commands: [] },
    ]);
    render(dialog);
    open(first);
    fireEvent.click(screen.getByText(ask));
    expect(screen.getByText('Yes, delete')).toBeTruthy();
    escape();
    open(then);
    expect(screen.queryByText('Yes, delete')).toBeNull();
    expect(screen.getByText(ask)).toBeTruthy();
  });
});

describe('settings', () => {
  const open = () => {
    setSettingsModalOpen(true);
    render(() => <SettingsModal />);
  };
  it('close on Escape when nothing was changed', () => {
    open();
    escape();
    expect(settingsModalOpen()).toBe(false);
  });
  it('ask before a click outside drops a change', () => {
    open();
    fireEvent.input(document.querySelector('.settings-username-input')!, { target: { value: 'Sam' } });
    outside();
    expect(settingsModalOpen()).toBe(true);
    expect(asked()).not.toBeNull();
  });
});

describe('project settings', () => {
  const open = () => {
    render(() => <ProjectSettingsModal />);
    setSettingsProjectId('p');
  };
  it('close on Escape when nothing was changed', () => {
    open();
    escape();
    expect(settingsProjectId()).toBeNull();
  });
  it.each([{ name: 'Escape', close: escape }, { name: 'a click outside', close: outside }])(
    'ask before $name drops a new name',
    ({ close }) => {
      open();
      fireEvent.input(screen.getByPlaceholderText('Project name'), { target: { value: 'shop v2' } });
      close();
      expect(settingsProjectId()).toBe('p');
      expect(asked()).not.toBeNull();
      fireEvent.click(screen.getByText('Discard'));
      expect(settingsProjectId()).toBeNull();
    },
  );
});

describe('the environment editor', () => {
  it('asks before Escape drops a typed variable', () => {
    setProjectEnvs({ environments: [{ id: 'e', name: 'local', vars: [] }], activeId: 'e' });
    setEnvModalOpen(true);
    render(() => <EnvironmentsModal />);
    fireEvent.click(screen.getByText('+ Add variable'));
    escape();
    expect(envModalOpen()).toBe(true);
    expect(asked()).not.toBeNull();
  });
});
