// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../types';

// wails.ts reads window.go when it is imported, so it has to exist first.
vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: { CheckPath: async () => true, ExecuteCommand: async () => 'ok' } } };
  (window as unknown as { runtime: unknown }).runtime = { EventsOn: () => () => {} };
});

import CommandRow from './CommandRow';
import ShortcutCard from './ShortcutCard';
import { setProjects, setSelectedId, updateCmdState } from '../store';
import { runKey } from '../lib/runKey';

const project: Project = {
  id: 'p', name: 'p', workingDir: '/', groups: [],
  commands: [{ id: 'c', label: 'Run the database migrations', command: 'migrate up', group: '' }],
  shortcuts: [{ id: 's', name: 'Bring up everything', commandIds: ['c'] }],
};

afterEach(cleanup);

describe('names that a narrow window cuts short', () => {
  it('can be read in full from a command row', () => {
    const { container } = render(() => <CommandRow cmd={project.commands[0]} />);
    expect(container.querySelector('.cmd-label')?.getAttribute('title')).toBe('Run the database migrations');
  });

  it('can be read in full from a shortcut card', () => {
    const { container } = render(() => <ShortcutCard shortcut={project.shortcuts![0]} project={project} onDelete={() => {}} />);
    expect(container.querySelector('.sc-name')?.getAttribute('title')).toBe('Bring up everything');
    expect(container.querySelector('.sc-step')?.getAttribute('title')).toBe('Run the database migrations');
  });
});

// Output opens below the row, which near the bottom of the list is out of sight.
describe('running a command', () => {
  it('keeps the row in view as its output fills it, until the list is scrolled', () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    setProjects([structuredClone(project)]);
    setSelectedId('p');
    render(() => <CommandRow cmd={project.commands[0]} />);

    fireEvent.click(screen.getByText('▶ Run'));
    const print = (line: string) => updateCmdState(runKey('p', 'c'), (s) => ({ ...s, lines: [...s.lines, line] }));
    scrolled.mockClear();
    print('one');
    expect(scrolled).toHaveBeenLastCalledWith({ block: 'nearest' });

    fireEvent.wheel(window);
    scrolled.mockClear();
    print('two');
    expect(scrolled).not.toHaveBeenCalled();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });
});
