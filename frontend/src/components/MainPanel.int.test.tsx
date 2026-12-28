// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@solidjs/testing-library';

const saved = vi.hoisted(() => {
  const saves: unknown[] = [];
  const App = { SaveProjects: async (p: unknown) => { saves.push(JSON.parse(JSON.stringify(p))); return 'ok'; } };
  (window as unknown as { go: unknown }).go = { main: { App } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return saves;
});

import { setProjects, setSelectedGroup, setSelectedId } from '../store';
import type { Project } from '../types';
import MainPanel from './MainPanel';

afterEach(cleanup);

const shop: Project = { id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [] };

describe('with no project showing', () => {
  const cases: { name: string; projects: Project[]; says: string }[] = [
    { name: 'a new install says how to start', projects: [], says: 'No projects yet: create one with + New Project, or scan a folder for yv.yaml files.' },
    { name: 'a list with none chosen asks for one', projects: [shop], says: 'Select a project' },
  ];
  it.each(cases)('$name', ({ projects, says }) => {
    setProjects(projects);
    setSelectedId(null);
    render(() => <MainPanel />);
    expect(document.getElementById('no-project')?.textContent).toBe(says);
  });
});

describe('a project with nothing to show', () => {
  const command = { id: 'c', label: 'Build', command: 'make', group: 'backend' };
  const cases: { name: string; project: Project; group: string; says: string | undefined }[] = [
    { name: 'no commands at all', project: shop, group: 'All', says: 'No commands yet. Add one below.' },
    { name: 'none in the chosen group', project: { ...shop, groups: ['web'], commands: [command] }, group: 'web', says: 'No commands in web yet. Add one below.' },
    { name: 'commands to show need no hint', project: { ...shop, commands: [command] }, group: 'All', says: undefined },
  ];
  it.each(cases)('$name', ({ project, group, says }) => {
    setProjects([project]);
    setSelectedId(project.id);
    setSelectedGroup(group);
    render(() => <MainPanel />);
    expect(document.querySelector('.commands-empty')?.textContent).toBe(says);
  });
});

// The quick-add box holds a script too: a one-line box joined a pasted one with
// spaces, so "npm install⏎npm start" installed packages called npm and start.
describe('adding a command', () => {
  const box = () => document.getElementById('add-cmd-command') as HTMLTextAreaElement;
  const added = () => (saved.at(-1) as Project[])[0].commands.map((c) => c.command);

  const open = () => {
    saved.length = 0;
    setProjects([{ ...shop, commands: [] }]);
    setSelectedId(shop.id);
    setSelectedGroup('All');
    render(() => <MainPanel />);
    fireEvent.input(document.getElementById('add-cmd-label')!, { target: { value: 'Start' } });
    fireEvent.input(box(), { target: { value: 'npm install\nnpm start' } });
  };

  it.each<{ how: string; send: () => unknown }>([
    { how: 'its button', send: () => fireEvent.click(document.getElementById('add-cmd-submit')!) },
    { how: 'Enter', send: () => fireEvent.keyDown(box(), { key: 'Enter' }) },
  ])('keeps every line, added with $how', async ({ send }) => {
    open();
    send();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(added()).toEqual(['npm install\nnpm start']);
    await vi.waitFor(() => expect(box().value).toBe(''));
  });

  // The boxes keep their text until the save is back, and a second Enter in
  // that time added the command again.
  it('adds it once when Enter is pressed again before the save is back', async () => {
    open();
    fireEvent.keyDown(box(), { key: 'Enter' });
    fireEvent.keyDown(box(), { key: 'Enter' });
    await vi.waitFor(() => expect(box().value).toBe(''));
    expect(saved).toHaveLength(1);
    expect(added()).toEqual(['npm install\nnpm start']);
  });

  it('leaves Shift+Enter to start a new line', () => {
    open();
    expect(fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })).toBe(true);
    expect(saved).toHaveLength(0);
  });
});
