// @vitest-environment jsdom
// Asking another device to connect, with only Go faked.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { Show } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const state = { cancelled: [] as string[], answer: (_: string) => {} };
  (window as unknown as { go: unknown }).go = {
    main: {
      App: {
        NewConnectionCode: async () => 'ABCD2345',
        // Waits for the other device, as Go does.
        ConnectToPeer: () => new Promise<string>((resolve) => { state.answer = resolve; }),
        CancelConnect: async (code: string) => {
          state.cancelled.push(code);
          return 'ok';
        },
      },
    },
  };
  return state;
});

import { openShareWith, resetShareState, sharePeer, shareStage } from '../../store';
import PeerConnectModal from './PeerConnectModal';

// As DiscoveryPanel renders it.
const Prompt = () => (
  <Show when={sharePeer() && shareStage() === 'connect'}>
    <PeerConnectModal />
  </Show>
);

async function ask() {
  openShareWith({ id: 'x', name: 'Bob', pinRequired: true });
  render(Prompt);
  await screen.findByText('Waiting for them to enter it…');
}

beforeEach(() => {
  fake.cancelled = [];
});
afterEach(() => {
  resetShareState();
  cleanup();
});

describe('giving up on a connection', () => {
  // The other device kept asking for the code until the request timed out, and
  // entering it there connected to someone who had stopped waiting.
  const ways: { name: string; leave: () => void }[] = [
    { name: 'with Cancel', leave: () => fireEvent.click(screen.getByText('Cancel')) },
    { name: 'with Escape', leave: () => fireEvent.keyDown(window, { key: 'Escape' }) },
    { name: 'because the device went', leave: () => resetShareState() },
  ];
  it.each(ways)('withdraws the request $name', async ({ leave }) => {
    await ask();
    leave();
    expect(fake.cancelled).toEqual(['ABCD2345']);
  });

  it('withdraws nothing once they have answered', async () => {
    await ask();
    fake.answer('ok');
    await vi.waitFor(() => expect(shareStage()).toBe('transfer'));
    expect(fake.cancelled).toEqual([]);
  });
});
