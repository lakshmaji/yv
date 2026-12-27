// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import { activeView, appMode, selectedId, setActiveView, setAppMode, setProjects, setSearchQuery, setSpotlightOpen } from '../store';
import Spotlight from './Spotlight';

// jsdom scrolls nothing.
Element.prototype.scrollIntoView = () => {};

afterEach(cleanup);

describe('revealing a search result', () => {
  const cases: { name: string; mode: 'commands' | 'board'; view: 'commands' | 'dashboard' | 'discovery' }[] = [
    { name: 'from the dashboard', mode: 'commands', view: 'dashboard' },
    { name: 'from the map', mode: 'commands', view: 'discovery' },
    { name: 'from the board', mode: 'board', view: 'commands' },
  ];
  it.each(cases)('shows the command $name', ({ mode, view }) => {
    setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [{ id: 'c1', label: 'Serve', command: 'go run .', group: '' }] }]);
    setAppMode(mode);
    setActiveView(view);
    setSpotlightOpen(true);
    setSearchQuery('serve');
    render(() => <Spotlight />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect([appMode(), activeView(), selectedId()]).toEqual(['commands', 'commands', 'p']);
  });
});
