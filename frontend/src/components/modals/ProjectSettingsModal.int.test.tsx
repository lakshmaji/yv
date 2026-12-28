// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import { setProjects, setSettingsProjectId } from '../../store';
import ProjectSettingsModal from './ProjectSettingsModal';

const project = (name: string) => [{ id: 'p', name, workingDir: '/shop', groups: [], commands: [] }];

afterEach(() => {
  cleanup();
  setSettingsProjectId(null);
});

describe('project settings', () => {
  // A share or a scan import reloads every project while the dialog is open.
  it('keeps what was typed when the projects are reloaded underneath', () => {
    setProjects(project('shop'));
    setSettingsProjectId('p');
    render(() => <ProjectSettingsModal />);
    const name = () => screen.getByPlaceholderText<HTMLInputElement>('Project name');
    fireEvent.input(name(), { target: { value: 'shop web' } });
    setProjects(project('shop'));
    expect(name().value).toBe('shop web');
  });
});
