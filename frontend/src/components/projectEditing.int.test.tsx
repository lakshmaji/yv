// @vitest-environment jsdom
// Editing a project through the runner's own screens, with only Go faked. Runs
// with Solid's browser build: its server build lets a store be written to
// directly, which would hide that these edits did nothing in the app.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../types';

const go = vi.hoisted(() => {
  const saved: unknown[] = [];
  const fake = {
    result: 'ok',
    saved,
    stopped: [] as string[],
    envsDeleted: [] as string[],
    onDisk: [] as unknown[],
    StopCommand: async (id: string) => {
      fake.stopped.push(id);
      return 'stopping';
    },
    DeleteEnvironments: async (id: string) => {
      fake.envsDeleted.push(id);
      return 'ok';
    },
    ApplyScanned: async () => 'Imported 1 project',
    LoadProjects: async () => fake.onDisk,
    MarkScanSeen: async () => 'ok',
    GetImportHistory: async () => [],
    SaveProjects: async (projects: unknown) => {
      saved.push(JSON.parse(JSON.stringify(projects)));
      return fake.result;
    },
    PickFolder: async () => '/picked',
    GetEnvironments: async () => ({ environments: [], activeId: '' }),
  };
  (window as unknown as { go: unknown; runtime: unknown }).go = { main: { App: fake } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return fake;
});

import {
  projects, selectedGroup, selectedId, setEditingCmd, setProjects, setScanHits, setScanModalOpen, setSelectedGroup,
  setSelectedId, setSettingsProjectId, updateCmdState,
} from '../store';
import { dismissNotice, notice } from '../lib/notify';
import { saveCommand } from '../lib/projectEdits';
import { runKey } from '../lib/runKey';
import GroupsPanel from './GroupsPanel';
import MainPanel from './MainPanel';
import EditCommandModal from './modals/EditCommandModal';
import ProjectSettingsModal from './modals/ProjectSettingsModal';
import ScanModal from './modals/ScanModal';
import ShortcutModal from './modals/ShortcutModal';

const [c1, c2, d1] = [runKey('p', 'c1'), runKey('p', 'c2'), runKey('q', 'd1')];
const fixture = (): Project[] => [
  {
    id: 'p', name: 'shop', workingDir: '/shop', groups: ['api', 'web'], groupPaths: { web: '/shop/web' },
    commands: [
      { id: 'c1', label: 'Serve', command: 'go run .', group: 'api' },
      { id: 'c2', label: 'Site', command: 'bun dev', group: 'web' },
    ],
    shortcuts: [{ id: 's1', name: 'Everything', commandIds: ['c1', 'c2'] }],
  },
  { id: 'q', name: 'docs', workingDir: '/docs', groups: [], commands: [{ id: 'd1', label: 'Publish', command: 'make', group: '' }] },
];

beforeEach(() => {
  while (notice()) dismissNotice();
  go.result = 'ok';
  go.saved.length = 0;
  go.stopped.length = 0;
  go.envsDeleted.length = 0;
  setEditingCmd(null);
  setSettingsProjectId(null);
  for (const key of [c1, c2, d1, runKey('q', 'c1')]) updateCmdState(key, { running: false });
  setProjects(fixture());
  setSelectedId('p');
  setSelectedGroup('All');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const app = () => render(() => (
  <>
    <GroupsPanel onResize={() => {}} />
    <MainPanel />
    <ShortcutModal />
    <EditCommandModal />
    <ProjectSettingsModal />
    <ScanModal />
  </>
));

const lastSaved = () => go.saved[go.saved.length - 1] as Project[];
const shortcutNames = () => [...document.querySelectorAll('.sc-name')].map((e) => e.textContent);
const saves = (n: number) => vi.waitFor(() => expect(go.saved).toHaveLength(n));

describe('shortcuts', () => {
  it('can be deleted', async () => {
    app();
    fireEvent.click(screen.getByTitle('Delete shortcut'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await saves(1);
    expect(lastSaved()[0].shortcuts).toEqual([]);
    expect(shortcutNames()).toEqual([]);
  });

  it.each<{ name: string; project: string; index: number; command: string; before: string[] }>([
    { name: 'a project that has some', project: 'p', index: 0, command: 'Serve', before: ['Everything'] },
    { name: 'a project that has none', project: 'q', index: 1, command: 'Publish', before: [] },
  ])('can be created in $name', async ({ project, index, command, before }) => {
    setSelectedId(project);
    app();
    fireEvent.click(screen.getByText('+ New Shortcut'));
    fireEvent.input(screen.getByPlaceholderText(/^Shortcut name/), { target: { value: 'Ship' } });
    fireEvent.click(screen.getByRole('checkbox', { name: command }));
    fireEvent.click(document.querySelector('.modal-box .btn-primary')!);
    await saves(1);
    expect(lastSaved()[index].shortcuts?.map((s) => s.name)).toEqual([...before, 'Ship']);
    await vi.waitFor(() => expect(document.querySelector('.modal-box')).toBeNull());
    expect(shortcutNames()).toEqual([...before, 'Ship']);
  });

  it('can be renamed', async () => {
    app();
    fireEvent.click(screen.getByTitle('Edit shortcut'));
    fireEvent.input(screen.getByPlaceholderText(/^Shortcut name/), { target: { value: 'Boot' } });
    fireEvent.click(document.querySelector('.modal-box .btn-primary')!);
    await saves(1);
    expect(lastSaved()[0].shortcuts).toEqual([{ id: 's1', name: 'Boot', commandIds: ['c1', 'c2'] }]);
    expect(shortcutNames()).toEqual(['Boot']);
  });

  // Deleting a command takes it out of every shortcut, which can empty one, and
  // running nothing turned the card green.
  it.each([
    { name: 'no command left', commandIds: [] as string[], steps: 'no commands', runs: false },
    { name: 'only commands that are gone', commandIds: ['gone'], steps: 'deleted', runs: false },
    { name: 'a command still there', commandIds: ['gone', 'c1'], steps: 'deleted→Serve', runs: true },
  ])('with $name, Run can be pressed: $runs', ({ commandIds, steps, runs }) => {
    const list = fixture();
    list[0].shortcuts = [{ id: 's1', name: 'Everything', commandIds }];
    setProjects(list);
    app();
    expect(document.querySelector('.sc-steps')?.textContent).toBe(steps);
    expect(document.querySelector<HTMLButtonElement>('.sc-run-btn')?.disabled).toBe(!runs);
  });

  it('stay as they were when the save fails', async () => {
    go.result = 'error: disk full';
    app();
    fireEvent.click(screen.getByTitle('Delete shortcut'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await vi.waitFor(() => expect(notice()).toBe('Save failed: error: disk full'));
    expect(shortcutNames()).toEqual(['Everything']);
  });
});

// One press of ✕ used to throw away a sequence put together by hand, or a
// group's folder and every command's place in it.
describe('deleting asks first', () => {
  it.each<{ name: string; button: string; still: () => unknown }>([
    { name: 'a shortcut', button: 'Delete shortcut', still: () => shortcutNames() },
    { name: 'a group', button: 'Delete group "web"', still: () => [...document.querySelectorAll('.group-name')].map((e) => e.textContent) },
  ])('$name, and Keep leaves it', async ({ button, still }) => {
    app();
    const before = still();
    fireEvent.click(screen.getByTitle(button));
    await Promise.resolve();
    expect(document.activeElement?.textContent).toBe('Keep');
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(still()).toEqual(before);
    expect(go.saved).toEqual([]);
  });

  it('but not for an empty group', async () => {
    setProjects(0, 'groups', ['api', 'web', 'empty']);
    app();
    fireEvent.click(screen.getByTitle('Delete group "empty"'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await saves(1);
    expect(lastSaved()[0].groups).toEqual(['api', 'web']);
  });

  it('drops the question when another project is selected', () => {
    setProjects(1, 'groups', ['web']);
    app();
    fireEvent.click(screen.getByTitle('Delete group "web"'));
    setSelectedId('q');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('groups', () => {
  // Either way it showed as a second "All" that could not be deleted.
  it.each<{ name: string; add: () => Promise<void> }>([
    {
      name: 'cannot be added as "All"',
      add: async () => {
        fireEvent.click(screen.getByText('+ Add Group'));
        fireEvent.input(screen.getByPlaceholderText('Group name'), { target: { value: 'All' } });
        fireEvent.click(screen.getByText('Add'));
        expect(screen.getByText('"All" already lists every command.')).toBeTruthy();
      },
    },
    { name: 'are not doubled by a command in "All"', add: async () => { setProjects(0, 'commands', 0, 'group', 'All'); } },
  ])('$name', async ({ add }) => {
    render(() => <GroupsPanel onResize={() => {}} />);
    await add();
    expect([...document.querySelectorAll('.group-name')].map((el) => el.textContent)).toEqual(['All', 'api', 'web']);
    expect(go.saved).toEqual([]);
  });

  // Unprevented, it went on to the app's own Escape and to any device's prompt.
  it('are not added after Escape, which the form keeps to itself', () => {
    render(() => <GroupsPanel onResize={() => {}} />);
    fireEvent.click(screen.getByText('+ Add Group'));
    expect(fireEvent.keyDown(screen.getByPlaceholderText('Group name'), { key: 'Escape' })).toBe(false);
    expect(screen.queryByPlaceholderText('Group name')).toBeNull();
  });

  const groupNames = () => [...document.querySelectorAll('.group-name')].map((el) => el.textContent);
  const rename = (from: string, to: string, key = 'Enter') => {
    fireEvent.dblClick(screen.getByTitle(from));
    const input = screen.getByLabelText<HTMLInputElement>('New group name');
    fireEvent.input(input, { target: { value: to } });
    fireEvent.keyDown(input, { key });
  };

  it('are renamed on their commands and their folder, and stay selected', async () => {
    setSelectedGroup('web');
    app();
    rename('web', 'frontend');
    await saves(1);
    const [p] = lastSaved();
    expect(p.groups).toEqual(['api', 'frontend']);
    expect(p.groupPaths).toEqual({ frontend: '/shop/web' });
    expect(p.commands.map((c) => c.group)).toEqual(['api', 'frontend']);
    await vi.waitFor(() => expect(groupNames()).toEqual(['All', 'api', 'frontend']));
    expect(document.getElementById('project-path')?.textContent).toBe('/shop/web');
  });

  it.each([
    { name: 'keep their name on Escape', to: 'frontend', key: 'Escape', says: undefined },
    { name: 'cannot take another group\'s name', to: 'api', key: 'Enter', says: 'A group named "api" already exists.' },
    { name: 'cannot be renamed "All"', to: 'All', key: 'Enter', says: '"All" already lists every command.' },
  ])('$name', ({ to, key, says }) => {
    app();
    rename('web', to, key);
    expect(screen.queryByLabelText('New group name')).toBeNull();
    expect(groupNames()).toEqual(['All', 'api', 'web']);
    expect(notice()).toBe(says);
    expect(go.saved).toEqual([]);
  });

  it('stay on All after the one showing is deleted, even when its name is used again', async () => {
    setProjects(0, 'groups', ['api', 'web', 'empty']);
    setSelectedGroup('empty');
    app();
    fireEvent.click(screen.getByTitle('Delete group "empty"'));
    await saves(1);
    await new Promise((done) => setTimeout(done)); // past the handler's own wait on the save
    setProjects(0, 'groups', ['api', 'web', 'empty']);
    expect([selectedGroup(), groupNames()]).toEqual(['All', ['All', 'api', 'empty', 'web']]);
  });

  // It left the list but stayed selected: an empty view, with no group lit.
  it.each([
    { save: 'ok', shown: 'All', listed: ['All', 'api', 'web'] },
    { save: 'disk full', shown: 'ops', listed: ['All', 'api', 'ops', 'web'] },
  ])('show $shown when their last command is moved out and the save says $save', async ({ save, shown, listed }) => {
    const lint = { id: 'c9', label: 'Lint', command: 'make lint', group: 'ops' };
    setProjects(0, 'commands', (all) => [...all, lint]);
    setSelectedGroup('ops');
    app();
    go.result = save;
    await saveCommand('p', { ...lint, group: 'api' });
    expect([selectedGroup(), groupNames()]).toEqual([shown, listed]);
    expect(document.querySelector('.group-item.active .group-name')?.textContent).toBe(shown);
  });

  it('can be given their own folder', async () => {
    setSelectedGroup('api');
    app();
    fireEvent.click(screen.getByText('Change Path'));
    await saves(1);
    expect(lastSaved()[0].groupPaths).toEqual({ web: '/shop/web', api: '/picked' });
    expect(document.getElementById('project-path')?.textContent).toBe('/picked');
  });

  // Setting a store object merges into it, so the old folder used to survive
  // and come back if the group was added again.
  it('forget their folder when deleted, and ungroup their commands', async () => {
    app();
    fireEvent.click(screen.getByTitle('Delete group "web"'));
    expect(screen.getByRole('alertdialog').textContent).toContain('Its command stays, ungrouped. Its folder is forgotten.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await saves(1);
    const [p] = lastSaved();
    expect(p.groups).toEqual(['api']);
    expect(p.groupPaths).toEqual({});
    expect(p.commands.map((c) => c.group)).toEqual(['api', '']);
  });
});

// A removed command has no row, and "stop all" only looks at commands that
// exist: left running, only quitting the app could stop it.
describe('removing what is running', () => {
  it('stops a deleted command, and says so first', async () => {
    updateCmdState(c1, { running: true });
    app();
    setEditingCmd('c1');
    fireEvent.click(screen.getByText('Delete Command'));
    expect(document.querySelector('.delete-confirm-label')?.textContent).toContain('It is running and will be stopped.');
    fireEvent.click(screen.getByText('Yes, delete'));
    await vi.waitFor(() => expect(go.stopped).toEqual([c1]));
    expect(lastSaved()[0].commands.map((c) => c.id)).toEqual(['c2']);
    expect(lastSaved()[0].shortcuts?.[0].commandIds).toEqual(['c2']);
  });

  // Another project's command with the same id kept it from being stopped.
  it('stops a deleted command whose id another project also uses', async () => {
    const [p, q] = fixture();
    setProjects([p, { ...q, commands: [...q.commands, { ...p.commands[0] }] }]);
    updateCmdState(c1, { running: true });
    updateCmdState(runKey('q', 'c1'), { running: true });
    app();
    setEditingCmd('c1');
    fireEvent.click(screen.getByText('Delete Command'));
    fireEvent.click(screen.getByText('Yes, delete'));
    await vi.waitFor(() => expect(go.stopped).toEqual([c1]));
  });

  it('stops a deleted project\'s commands and keeps the project on screen', async () => {
    updateCmdState(d1, { running: true });
    app();
    setSettingsProjectId('q');
    fireEvent.click(screen.getByText('Delete Project'));
    expect(document.querySelector('.delete-confirm-label')?.textContent).toContain('running commands will be stopped');
    fireEvent.click(screen.getByText('Yes, delete'));
    await vi.waitFor(() => expect(go.envsDeleted).toEqual(['q']));
    expect(go.stopped).toEqual([d1]);
    expect(lastSaved().map((p) => p.id)).toEqual(['p']);
    expect(selectedId()).toBe('p');
  });

  it('keeps a project and its secrets when it cannot be deleted', async () => {
    go.result = 'error: disk full';
    app();
    setSettingsProjectId('q');
    fireEvent.click(screen.getByText('Delete Project'));
    fireEvent.click(screen.getByText('Yes, delete'));
    await vi.waitFor(() => expect(notice()).toBe('Save failed: error: disk full'));
    expect(go.envsDeleted).toEqual([]);
    expect(projects.map((p) => p.id)).toEqual(['p', 'q']);
  });

  it('stops a command an import removed', async () => {
    updateCmdState(c1, { running: true });
    const [p, q] = fixture();
    go.onDisk = [{ ...p, commands: p.commands.slice(1) }, q];
    setScanHits([{ path: '/x/yv.yaml', dir: '/x', hash: 'h', exists: false, project: p }]);
    app();
    setScanModalOpen(true);
    const button = await screen.findByText<HTMLButtonElement>('Import 1 project');
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await vi.waitFor(() => expect(go.stopped).toEqual([c1]));
  });
});

// yv.yaml may leave a command's label out. Saving such a command did nothing,
// without a word.
describe('a command without a label', () => {
  const unnamed = () => {
    const [p, q] = fixture();
    setProjects([{ ...p, commands: [{ id: 'up', label: '', command: 'docker compose up', group: 'api' }] }, q]);
    app();
    setEditingCmd('up');
  };
  const field = (placeholder: string) => document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`.modal-box [placeholder="${placeholder}"]`)!;

  it('goes by its id, and saves as it is', async () => {
    unnamed();
    expect(document.querySelector('.cmd-label')?.textContent).toBe('up');
    fireEvent.input(field('Group'), { target: { value: 'web' } });
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(lastSaved()[0].commands[0]).toMatchObject({ label: '', group: 'web' }));
  });

  it.each([
    { name: 'says why an empty command is not saved', id: 'up', placeholder: 'shell command…', message: 'Enter the shell command.' },
    { name: 'says why a label cannot be cleared', id: 'c1', placeholder: 'Label', message: 'Enter a label.' },
  ])('$name', async ({ id, placeholder, message }) => {
    if (id === 'up') unnamed();
    else {
      app();
      setEditingCmd(id);
    }
    fireEvent.input(field(placeholder), { target: { value: ' ' } });
    fireEvent.click(screen.getByText('Save'));
    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(go.saved).toEqual([]);
  });
});

describe('project settings', () => {
  it('says a name is needed instead of ignoring Save', async () => {
    app();
    setSettingsProjectId('q');
    fireEvent.input(screen.getByDisplayValue('docs'), { target: { value: '  ' } });
    fireEvent.click(screen.getByText('Save'));
    expect(notice()).toBe('Enter a project name.');
  });
});

describe('editing a command', () => {
  it('keeps the command as it was, and the form as typed, when the save fails', async () => {
    go.result = 'error: disk full';
    app();
    setEditingCmd('c1');
    const label = () => document.querySelector<HTMLInputElement>('.edit-command-box input')!;
    fireEvent.input(label(), { target: { value: 'Serve it' } });
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(notice()).toContain('Save failed'));
    expect(projects[0].commands[0].label).toBe('Serve');
    expect(label().value).toBe('Serve it');

    go.result = 'ok';
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(document.querySelector('.edit-command-box')).toBeNull());
    expect(projects[0].commands[0].label).toBe('Serve it');
  });
});

describe('duplicating a command', () => {
  const label = () => document.querySelector<HTMLInputElement>('.edit-command-box input')!;
  const script = () => document.querySelector<HTMLTextAreaElement>('.edit-command-box textarea')!;
  const commands = () => projects[0].commands.map((c) => [c.label, c.command, c.group]);
  const duplicate = () => fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));

  it('adds what the form shows after the original, and opens the copy to be named', async () => {
    app();
    setEditingCmd('c1');
    fireEvent.input(script(), { target: { value: 'go run . -v' } });
    duplicate();
    await vi.waitFor(() => expect(label().value).toBe('Serve (copy)'));
    expect(commands()).toEqual([['Serve', 'go run .', 'api'], ['Serve (copy)', 'go run . -v', 'api'], ['Site', 'bun dev', 'web']]);
    expect(projects[0].commands[1].id).not.toBe('c1');
    await vi.waitFor(() => expect(document.activeElement).toBe(label()));
    // The editor is on the copy now: what is saved from here changes it alone.
    fireEvent.input(label(), { target: { value: 'Serve verbose' } });
    fireEvent.click(screen.getByText('Save'));
    await saves(2);
    expect(commands()).toEqual([['Serve', 'go run .', 'api'], ['Serve verbose', 'go run . -v', 'api'], ['Site', 'bun dev', 'web']]);
  });

  const refusals: { name: string; fail: boolean; script: string; says: () => unknown; want: string }[] = [
    { name: 'with no command', fail: false, script: ' ', says: () => screen.getByRole('alert').textContent, want: 'Enter the shell command.' },
    { name: 'when the save fails', fail: true, script: 'go run . -v', says: notice, want: 'Save failed: error: disk full' },
  ];
  it.each(refusals)('adds nothing $name, and stays on the original', async ({ fail, script: typed, says, want }) => {
    if (fail) go.result = 'error: disk full';
    app();
    setEditingCmd('c1');
    fireEvent.input(script(), { target: { value: typed } });
    duplicate();
    await vi.waitFor(() => expect(says()).toBe(want));
    expect(commands()).toEqual([['Serve', 'go run .', 'api'], ['Site', 'bun dev', 'web']]);
    expect(label().value).toBe('Serve');
  });

  it('makes one copy of a double click', async () => {
    app();
    setEditingCmd('c1');
    duplicate();
    duplicate();
    await vi.waitFor(() => expect(label().value).toBe('Serve (copy)'));
    expect(projects[0].commands).toHaveLength(3);
  });
});

describe('the description toolbar', () => {
  // Assigning a textarea's value throws its undo away, so a button has to
  // insert the way typing does (execCommand, which jsdom lacks).
  it('changes the text as an edit the field can undo', async () => {
    const typed: { command: string; value?: string; range: number[] }[] = [];
    const insert = vi.fn((command: string, _: boolean, value?: string) => {
      const el = document.activeElement as HTMLTextAreaElement;
      typed.push({ command, value, range: [el.selectionStart, el.selectionEnd] });
      el.setRangeText(value ?? '', el.selectionStart, el.selectionEnd, 'end');
      fireEvent.input(el);
      return true;
    });
    Object.defineProperty(document, 'execCommand', { value: insert, configurable: true });
    app();
    setEditingCmd('c1');
    const box = document.querySelector<HTMLTextAreaElement>('.description-input')!;
    fireEvent.input(box, { target: { value: 'hello world' } });
    box.setSelectionRange(6, 11);
    fireEvent.click(screen.getByTitle(/^Bold/));
    delete (document as { execCommand?: unknown }).execCommand;

    expect(typed).toEqual([{ command: 'insertText', value: '**world**', range: [6, 11] }]);
    expect(box.value).toBe('hello **world**');
    expect([box.selectionStart, box.selectionEnd]).toEqual([6, 15]);
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(lastSaved()[0].commands[0].description).toBe('hello **world**'));
  });

  const chords: { key: string; want: string }[] = [
    { key: 'b', want: 'hello **world**' },
    { key: 'i', want: 'hello _world_' },
  ];
  it.each(chords)('formats on ⌘$key, and takes it off on the second press', ({ key, want }) => {
    app();
    setEditingCmd('c1');
    const box = document.querySelector<HTMLTextAreaElement>('.description-input')!;
    fireEvent.input(box, { target: { value: 'hello world' } });
    box.setSelectionRange(6, 11);
    // jsdom's platform is not macOS, where Ctrl is the modifier.
    expect(fireEvent.keyDown(box, { key, ctrlKey: true })).toBe(false);
    expect(box.value).toBe(want);
    fireEvent.keyDown(box, { key, ctrlKey: true });
    expect(box.value).toBe('hello world');
    expect([box.selectionStart, box.selectionEnd]).toEqual([6, 11]);
  });
});

// A yv.yaml command may be several lines. A one-line box drops every line break
// as soon as it is typed in, so the lines ran together and were saved so.
describe('a command of several lines', () => {
  const box = (at: number) =>
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.edit-command-box [placeholder="shell command…"]')[at];

  it.each<{ what: string; at: number; want: object }>([
    { what: 'the command', at: 0, want: { command: 'cd api\ngo run . -v' } },
    { what: 'a pre-command', at: 1, want: { preCommands: ['set -a\n. ./.env -v'] } },
    { what: 'a post-command', at: 2, want: { postCommands: [{ command: 'sleep 1\ncurl localhost -v' }] } },
  ])('keeps its lines when $what is typed in', async ({ at, want }) => {
    const [p, q] = fixture();
    setProjects([{ ...p, commands: [{
      id: 'c1', label: 'Serve', group: 'api', command: 'cd api\ngo run .',
      preCommands: ['set -a\n. ./.env'], postCommands: [{ command: 'sleep 1\ncurl localhost' }],
    }] }, q]);
    app();
    setEditingCmd('c1');
    fireEvent.input(box(at), { target: { value: `${box(at).value} -v` } });
    fireEvent.click(screen.getByText('Save'));
    await vi.waitFor(() => expect(lastSaved()[0].commands[0]).toMatchObject(want));
  });
});
