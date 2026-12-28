// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import { setProjects, setSearchQuery, setSpotlightOpen, spotlightOpen } from '../store';
import Spotlight from '../components/Spotlight';
import { guardComposing } from './composingKeys';

Element.prototype.scrollIntoView = () => {};

let unguard = () => {};
afterEach(() => {
  unguard();
  cleanup();
});

describe('keys while an input method is composing', () => {
  it.each([
    { name: 'the Enter WebKit sends as it ends', key: { key: 'Enter', keyCode: 229 }, stillOpen: true },
    { name: 'an Enter in the middle of one', key: { key: 'Enter', isComposing: true }, stillOpen: true },
    { name: 'the Escape that drops it', key: { key: 'Escape', keyCode: 229 }, stillOpen: true },
    { name: 'a plain Enter afterwards', key: { key: 'Enter', keyCode: 13 }, stillOpen: false },
    { name: 'a plain Escape', key: { key: 'Escape', keyCode: 27 }, stillOpen: false },
  ])('search: $name', ({ key, stillOpen }) => {
    unguard = guardComposing();
    setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [{ id: 'c1', label: 'Serve', command: 'go run .', group: '' }] }]);
    setSpotlightOpen(true);
    setSearchQuery('serve');
    render(() => <Spotlight />);
    fireEvent.keyDown(screen.getByRole('textbox'), key);
    expect(spotlightOpen()).toBe(stillOpen);
  });

  it('reach no listener added later', () => {
    unguard = guardComposing();
    const heard: string[] = [];
    const listen = (e: KeyboardEvent) => heard.push(e.key);
    window.addEventListener('keydown', listen);
    document.addEventListener('keydown', listen);
    fireEvent.keyDown(document.body, { key: 'Enter', keyCode: 229 });
    fireEvent.keyDown(document.body, { key: 'a', keyCode: 65 });
    window.removeEventListener('keydown', listen);
    document.removeEventListener('keydown', listen);
    expect(heard).toEqual(['a', 'a']);
  });
});
