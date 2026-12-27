// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const state = { finish: (_: string) => {} };
  (window as unknown as { go: unknown }).go = {
    main: { App: { InitiateShare: () => new Promise<string>((resolve) => { state.finish = resolve; }) } },
  };
  return state;
});

import { openShareWith, pinAccepted, setProjects, setSelectedId, sharePeer, shareDone } from '../../store';
import ShareModal from './ShareModal';

afterEach(cleanup);

describe('the share dialog', () => {
  // Escape closed it mid-send, and the send's outcome later showed in the
  // dialog for whichever device was picked next.
  it('stays open on Escape until the send is over', async () => {
    setProjects([{ id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [] }]);
    setSelectedId('p');
    openShareWith({ id: 'x', name: 'Bob', pinRequired: true });
    pinAccepted('ABCD2345');
    render(() => <ShareModal />);
    fireEvent.click(screen.getByText('Send'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sharePeer()?.name).toBe('Bob');

    fake.finish('ok');
    await vi.waitFor(() => expect(shareDone()).toBe('Sent shop to Bob'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sharePeer()).toBeNull();
  });
});
