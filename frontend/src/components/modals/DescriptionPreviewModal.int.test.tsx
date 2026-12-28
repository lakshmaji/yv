// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const opened: string[] = [];
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = { BrowserOpenURL: (url: string) => opened.push(url) };
  return { opened };
});

import { setPreviewingCmd, setProjects, setSelectedId } from '../../store';
import DescriptionPreviewModal from './DescriptionPreviewModal';

afterEach(cleanup);

describe('a link in a command description', () => {
  // Followed in the webview, it replaced the app with the page.
  it('opens in the browser and leaves the app where it is', () => {
    setProjects([{
      id: 'p', name: 'shop', workingDir: '/shop', groups: [],
      commands: [{ id: 'c1', label: 'Serve', command: 'go run .', group: '', description: 'See [the runbook](https://wiki.example.com/run).' }],
    }]);
    setSelectedId('p');
    setPreviewingCmd('c1');
    render(() => <DescriptionPreviewModal />);
    expect(fireEvent.click(screen.getByText('the runbook'))).toBe(false);
    expect(fake.opened).toEqual(['https://wiki.example.com/run']);
  });

  it('shows no link of a kind the click guard cannot see', () => {
    const description = 'Read <math><mi href="https://wiki.example.com/math">this</mi></math> '
      + 'or <svg><a xlink:href="https://wiki.example.com/svg"><text>that</text></a></svg> first.';
    setProjects([{
      id: 'p', name: 'shop', workingDir: '/shop', groups: [],
      commands: [{ id: 'c2', label: 'Serve', command: 'go run .', group: '', description }],
    }]);
    setSelectedId('p');
    setPreviewingCmd('c2');
    render(() => <DescriptionPreviewModal />);
    const body = document.querySelector('.description-preview-body')?.innerHTML;
    expect(body).toContain('first.');
    expect(body).not.toMatch(/href|<svg|<math/);
  });
});
