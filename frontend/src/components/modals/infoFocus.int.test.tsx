// @vitest-environment jsdom
// Keyboard Shortcuts, About and the update dialog open over whatever is up, by
// the menu or on their own, so what is typed must stop reaching it.
import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const w = window as unknown as { go: unknown; runtime: unknown };
  w.go = { main: { App: new Proxy({}, { get: () => async () => '' }) } };
  w.runtime = new Proxy({}, { get: () => () => () => {} });
});

import { setAboutModalOpen, setShortcutsModalOpen, setUpdateModalOpen } from '../../store';
import AboutModal from './AboutModal';
import KeyboardShortcutsModal from './KeyboardShortcutsModal';
import UpdateModal from './UpdateModal';

afterEach(cleanup);

const dialogs = [
  { name: 'the keyboard shortcuts', Dialog: KeyboardShortcutsModal, open: setShortcutsModalOpen },
  { name: 'About', Dialog: AboutModal, open: setAboutModalOpen },
  { name: 'the update dialog', Dialog: UpdateModal, open: setUpdateModalOpen },
];

describe('a dialog that only tells', () => {
  it.each(dialogs)('takes the focus while $name is open, and gives it back', async ({ Dialog, open }) => {
    render(() => <><input aria-label="behind" /><Dialog /></>);
    const behind = screen.getByLabelText('behind');
    behind.focus();
    open(true);
    await Promise.resolve();
    expect(document.activeElement?.getAttribute('title')).toBe('Close');
    open(false);
    expect(document.activeElement).toBe(behind);
  });
});
