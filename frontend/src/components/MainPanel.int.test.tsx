// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@solidjs/testing-library';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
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
    { name: 'none in the chosen group', project: { ...shop, commands: [command] }, group: 'web', says: 'No commands in web yet. Add one below.' },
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
