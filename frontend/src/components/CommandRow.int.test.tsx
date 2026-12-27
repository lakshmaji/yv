// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../types';

// wails.ts reads window.go when it is imported, so it has to exist first.
const stops = vi.hoisted(() => {
  const stops: string[] = [];
  const App = {
    CheckPath: async () => true,
    ExecuteCommand: async () => 'ok',
    StopCommand: async (key: string) => {
      stops.push(key);
      return 'stopping';
    },
  };
  (window as unknown as { go: unknown }).go = { main: { App } };
  (window as unknown as { runtime: unknown }).runtime = { EventsOn: () => () => {} };
  return stops;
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

afterEach(() => {
  cleanup();
  stops.length = 0;
});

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

// Run and Stop share a spot, so the second half of a double-click on one landed
// on the other. Mouse clicks count up in `detail`; keyboard ones are 0.
describe('a double-click', () => {
  it.each([
    { name: 'on a command', card: false },
    { name: 'on a shortcut', card: true },
  ])('$name runs it without stopping it again', async ({ name, card }) => {
    const own: Project = { ...structuredClone(project), id: name };
    setProjects([own]);
    setSelectedId(own.id);
    render(() => card
      ? <ShortcutCard shortcut={own.shortcuts![0]} project={own} onDelete={() => {}} />
      : <CommandRow cmd={own.commands[0]} />);

    fireEvent.click(screen.getByText('▶ Run'), { detail: 1 });
    fireEvent.click(await screen.findByText('■ Stop'), { detail: 2 });
    await Promise.resolve();
    expect(stops).toEqual([]);

    // A click of its own stops it, from the keyboard too.
    fireEvent.click(screen.getByText('■ Stop'), { detail: 0 });
    await vi.waitFor(() => expect(stops).toEqual([runKey(name, 'c')]));
  });
});

// The running step may sit in a group that is not shown, so the card stops it.
describe('a running shortcut', () => {
  it('offers Stop in place of Run, which stops its step', async () => {
    // Its own project: a run nothing reports done stays running in the store.
    const own: Project = { ...structuredClone(project), id: 'own' };
    setProjects([own]);
    setSelectedId('own');
    render(() => <ShortcutCard shortcut={own.shortcuts![0]} project={own} onDelete={() => {}} />);

    fireEvent.click(screen.getByText('▶ Run'));
    expect(screen.queryByText('▶ Run')).toBeNull();
    fireEvent.click(await screen.findByText('■ Stop'));
    await vi.waitFor(() => expect(stops).toEqual([runKey('own', 'c')]));
  });
});
