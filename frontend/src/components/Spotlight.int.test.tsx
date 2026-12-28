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

describe('a click on the panel', () => {
  // It moved the focus to the page, where ↑ ↓ ↵ did nothing.
  it('keeps the typing in the field', () => {
    setSpotlightOpen(true);
    render(() => <Spotlight />);
    const input = screen.getByRole('textbox');
    input.blur();
    fireEvent.click(screen.getByText('navigate'));
    expect(document.activeElement).toBe(input);
  });
});

describe('the pointer over the results', () => {
  // The browser reports a move under a resting pointer when the list scrolls,
  // which used to take the selection back from the arrow keys.
  it('picks a row only when it moves', () => {
    const commands = ['one', 'two', 'three'].map((n, i) => ({ id: `c${i}`, label: `task ${n}`, command: n, group: '' }));
    setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands }]);
    setSpotlightOpen(true);
    setSearchQuery('task');
    render(() => <Spotlight />);
    const input = screen.getByRole('textbox');
    const rows = () => [...document.querySelectorAll('.spotlight-row')];
    const selected = () => rows().findIndex((r) => r.classList.contains('selected'));
    // What the browser sends when a row arrives under the pointer, moved or not.
    const at = (row: number, clientY: number) => {
      fireEvent.mouseEnter(rows()[row], { clientX: 50, clientY });
      fireEvent.mouseMove(rows()[row], { clientX: 50, clientY });
    };

    at(0, 100);
    at(2, 160);
    expect(selected()).toBe(2);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    at(2, 160);
    expect(selected()).toBe(0);
    at(1, 130);
    expect(selected()).toBe(1);
  });
});

describe('the count of matches', () => {
  // Only fifty are listed, and the count said fifty of however many there were.
  const cases: { name: string; commands: number; rows: number; count: string }[] = [
    { name: 'is how many are listed', commands: 3, rows: 3, count: '3' },
    { name: 'says how many are left out', commands: 60, rows: 50, count: '50 of 60' },
  ];
  it.each(cases)('$name', ({ commands, rows, count }) => {
    const list = Array.from({ length: commands }, (_, i) => ({ id: `c${i}`, label: `task ${i}`, command: 'x', group: '' }));
    setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: list }]);
    setSpotlightOpen(true);
    setSearchQuery('task');
    render(() => <Spotlight />);
    expect(document.querySelectorAll('.spotlight-row')).toHaveLength(rows);
    expect(document.querySelector('.spotlight-count')?.textContent).toBe(count);
  });
});
