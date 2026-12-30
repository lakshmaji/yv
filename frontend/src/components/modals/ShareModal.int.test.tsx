// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const state = { finish: (_: string) => {} };
  const send = () => new Promise<string>((resolve) => { state.finish = resolve; });
  (window as unknown as { go: unknown }).go = {
    main: { App: { InitiateShare: send, InitiateFileShare: send, PickFilesToShare: async () => ['/shop/build.zip'] } },
  };
  return state;
});

import { openShareWith, pinAccepted, setProjects, setSelectedId, setSendProgress, sharePeer, shareDone } from '../../store';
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

  // A config arriving from another device reloads the list behind the dialog,
  // which then showed the first project while Send took the chosen one.
  it('goes on naming the chosen project when the projects are reloaded', () => {
    const list = () => ['shop', 'docs'].map((name) => ({ id: name, name, workingDir: '/' + name, groups: [], commands: [] }));
    setProjects(list());
    setSelectedId('docs');
    openShareWith({ id: 'x', name: 'Bob', pinRequired: true });
    pinAccepted('ABCD2345');
    render(() => <ShareModal />);
    const picker = document.querySelector<HTMLButtonElement>('.share-project-select')!;
    expect(picker.value).toBe('docs');
    setProjects(list());
    expect(picker.value).toBe('docs');
  });

  // "connect" in the name turned this into "Connection lost".
  it('says which file cannot be sent, whatever it is called', async () => {
    openShareWith({ id: 'x', name: 'Bob', pinRequired: true });
    pinAccepted('ABCD2345');
    render(() => <ShareModal />);
    fireEvent.click(screen.getByText('Files'));
    fireEvent.click(screen.getByText('+ Add files…'));
    await screen.findByText('build.zip');
    fireEvent.click(screen.getByText('Send'));
    fake.finish('error: connect-demo.mp4 is 600.0 MB — 500.0 MB at most per file');
    expect(await screen.findByText('connect-demo.mp4 is 600.0 MB — 500.0 MB at most per file')).toBeTruthy();
  });

  it('a second try does not show how far the first one got', async () => {
    openShareWith({ id: 'x', name: 'Bob', pinRequired: true });
    pinAccepted('ABCD2345');
    render(() => <ShareModal />);
    fireEvent.click(screen.getByText('Files'));
    fireEvent.click(screen.getByText('+ Add files…'));
    await screen.findByText('build.zip');
    fireEvent.click(screen.getByText('Send'));
    setSendProgress({ transferId: 't1', direction: 'send', bytes: 5, total: 10 });
    fake.finish('error: stream reset');
    fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
    expect(screen.getByRole('button', { name: 'Waiting for them to accept…' })).toBeTruthy();
    expect(document.querySelector('.share-progress')).toBeNull();
    fake.finish('ok');
  });
});
