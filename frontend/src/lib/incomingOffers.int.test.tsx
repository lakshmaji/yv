// @vitest-environment jsdom
// The prompt for another device's offer, with only Go faked.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { Show } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const state = { result: 'ok', sent: [] as [string, boolean][] };
  (window as unknown as { go: unknown }).go = {
    main: {
      App: {
        RespondToShare: async (id: string, accept: boolean) => {
          state.sent.push([id, accept]);
          return state.result;
        },
      },
    },
  };
  return state;
});

import IncomingShareModal from '../components/modals/IncomingShareModal';
import { incomingShare } from '../store';
import type { IncomingShare } from '../types';
import { closeOffer, offerArrived, offerExpired, offerFailed } from './incomingOffers';
import { dismissNotice, notice } from './notify';

const offer = (transferId: string, fromName: string): IncomingShare => ({ transferId, fromName, scope: 'app', projectCount: 1 });
const alice = offer('a', 'Alice');
const bob = offer('b', 'Bob');

// As App renders it: a fresh prompt for each offer.
const Prompt = () => (
  <Show when={incomingShare()?.transferId} keyed>
    <IncomingShareModal />
  </Show>
);
const title = () => document.querySelector('.modal-title')?.textContent ?? '';
const button = (name: string) => screen.getByText(name) as HTMLButtonElement;
/** Accept, once the prompt has been up long enough to take it. */
async function accept() {
  await vi.waitFor(() => expect(button('Accept').disabled).toBe(false));
  fireEvent.click(button('Accept'));
}

beforeEach(() => {
  Object.assign(fake, { result: 'ok', sent: [] });
});
afterEach(() => {
  while (incomingShare()) closeOffer();
  while (notice()) dismissNotice();
  cleanup();
});

describe('offers from nearby devices', () => {
  // The answer was ignored, so the prompt said Receiving… with both buttons
  // disabled until the app was restarted.
  it('says so when one is accepted too late, and closes', async () => {
    offerArrived(alice);
    render(Prompt);
    fake.result = 'error: that transfer is no longer waiting';
    await accept();
    expect(await screen.findByText('This offer expired before it was answered.')).toBeTruthy();
    fireEvent.click(screen.getByText('Close'));
    expect(incomingShare()).toBeNull();
  });

  it('keeps a second one waiting until the first is answered', async () => {
    offerArrived(alice);
    offerArrived(bob);
    render(Prompt);
    expect(title()).toBe('Alice wants to share');
    fireEvent.click(screen.getByText('Decline'));
    await vi.waitFor(() => expect(title()).toBe('Bob wants to share'));
    expect(fake.sent).toEqual([['a', false]]);
  });

  // Accept appears where the last offer's Done was, so a click meant for that
  // must not take this one.
  it('cannot be accepted the moment it appears', () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    offerArrived(alice);
    render(Prompt);
    fireEvent.click(button('Accept'));
    expect(fake.sent).toEqual([]);
    vi.advanceTimersByTime(500);
    fireEvent.click(button('Accept'));
    expect(fake.sent).toEqual([['a', true]]);
  });

  const doubles = ['Decline', 'Accept'];
  it.each(doubles)('is not answered by the second click of a double-click on %s', async (name) => {
    offerArrived(alice);
    render(Prompt);
    await vi.waitFor(() => expect(button('Accept').disabled).toBe(false));
    fireEvent.click(button(name), { detail: 2 });
    expect(fake.sent).toEqual([]);
  });

  it('drops a waiting one that expires', async () => {
    offerArrived(alice);
    offerArrived(bob);
    offerExpired('b');
    render(Prompt);
    fireEvent.click(screen.getByText('Decline'));
    await vi.waitFor(() => expect(incomingShare()).toBeNull());
  });

  it('says so when the one on screen expires', () => {
    offerArrived(alice);
    render(Prompt);
    offerExpired('a');
    expect(screen.getByText('This offer expired before it was answered.')).toBeTruthy();
  });

  it('reports a failure of another transfer apart from the prompt', () => {
    offerArrived(alice);
    render(Prompt);
    offerFailed({ transferId: 'x', message: 'Carol tried to send 2 GB, but there is only 1 GB free.' });
    expect([title(), notice()]).toEqual(['Alice wants to share', 'Carol tried to send 2 GB, but there is only 1 GB free.']);
  });
});
