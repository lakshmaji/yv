// The Commands | Board switch: it changes only which app shows, never which
// command view was open.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { activeView, appMode, setActiveView, setAppMode } from '../store';
import AppTabs from './AppTabs';

afterEach(() => {
  cleanup();
  setAppMode('commands');
  setActiveView('commands');
});

describe('AppTabs', () => {
  const views = ['commands', 'dashboard', 'discovery'] as const;

  it.each(views)('Board and back keeps the %s view', (view) => {
    setActiveView(view);
    render(() => <AppTabs />);
    fireEvent.click(screen.getByRole('tab', { name: 'Board' }));
    expect(appMode()).toBe('board');
    expect(screen.getByRole('tab', { name: 'Board' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Commands' }));
    expect(appMode()).toBe('commands');
    expect(activeView()).toBe(view);
  });
});
