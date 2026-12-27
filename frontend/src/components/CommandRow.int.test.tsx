// @vitest-environment jsdom
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../types';

// wails.ts reads window.go when it is imported, so it has to exist first.
vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
});

import CommandRow from './CommandRow';
import ShortcutCard from './ShortcutCard';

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
