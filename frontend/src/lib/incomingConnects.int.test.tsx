// @vitest-environment jsdom
// Devices asking to connect, through the app's own wiring, with only Go faked.
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { events, answered } = vi.hoisted(() => {
  const w = window as unknown as { go: unknown; runtime: unknown; matchMedia: unknown };
  const on = new Map<string, (arg: unknown) => void>();
  /** What Go was told about requests. */
  const told: unknown[][] = [];
  const answer = (name: string, args: unknown[]) => {
    if (name.endsWith('ConnectRequest')) told.push([name, ...args]);
    return name === 'GetSettings' ? {} : /^(Load|List|Get|Pick)/.test(name) ? [] : 'ok';
  };
  w.go = { main: { App: new Proxy({}, { get: (_, k) => async (...args: unknown[]) => answer(String(k), args) }) } };
  w.runtime = new Proxy({}, {
    get: (_, k) => (k === 'EventsOn'
      ? (name: string, f: (arg: unknown) => void) => { on.set(name, f); return () => on.delete(name); }
      : () => () => {}),
  });
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  return { events: on, answered: told };
});

import App from '../App';
import { incomingConnect, setIncomingConnect } from '../store';

const send = (name: string, arg: unknown) => events.get(name)!(arg);
const asks = (requestId: string, peerId: string, fromName: string) =>
  send('share:connect-request', { requestId, peerId, fromName });
const closes = (requestId: string) => send('share:connect-closed', { requestId });
const title = () => document.querySelector('.connect-modal .modal-title')?.textContent ?? '';

beforeEach(async () => {
  render(() => <App />);
  await vi.waitFor(() => expect(events.has('share:connect-request')).toBe(true));
});
afterEach(() => {
  while (incomingConnect()) closes(incomingConnect()!.requestId);
  setIncomingConnect(null);
  answered.length = 0;
  cleanup();
});

describe('two devices asking to connect at once', () => {
  // The second took the first one's place while its code was being typed, and
  // the first could not be answered at all.
  it('keeps the second waiting while the first is on screen', async () => {
    asks('r1', 'a', 'Alice');
    const box = screen.getByPlaceholderText('ABCD2345') as HTMLInputElement;
    fireEvent.input(box, { target: { value: 'abcd' } });
    asks('r2', 'b', 'Bob');
    expect(title()).toBe('Alice wants to connect');
    expect((screen.getByPlaceholderText('ABCD2345') as HTMLInputElement).value).toBe('ABCD');
  });

  const ends: { name: string; end: () => unknown; told: unknown[][] }[] = [
    { name: 'declined', end: () => fireEvent.click(screen.getByText('Decline')), told: [['DeclineConnectRequest', 'r1']] },
    { name: 'answered', end: () => {
      fireEvent.input(screen.getByPlaceholderText('ABCD2345'), { target: { value: 'ABCD2345' } });
      fireEvent.click(screen.getByText('Connect'));
    }, told: [['AnswerConnectRequest', 'r1', 'ABCD2345']] },
    { name: 'timed out', end: () => closes('r1'), told: [] },
    { name: 'lost with its device', end: () => send('peer:lost', { id: 'a' }), told: [] },
  ];
  it.each(ends)('shows the second once the first is $name', async ({ end, told }) => {
    asks('r1', 'a', 'Alice');
    asks('r2', 'b', 'Bob');
    end();
    await vi.waitFor(() => expect(title()).toBe('Bob wants to connect'));
    expect(answered).toEqual(told);
  });

  const gone: { name: string; end: () => void }[] = [
    { name: 'times out', end: () => closes('r2') },
    { name: 'is lost', end: () => send('peer:lost', { id: 'b' }) },
  ];
  it.each(gone)('forgets a waiting one that $name', ({ end }) => {
    asks('r1', 'a', 'Alice');
    asks('r2', 'b', 'Bob');
    end();
    closes('r1');
    expect(incomingConnect()).toBeNull();
  });

  // Cancel there leaves the request here; asking again must not queue behind it.
  it('lets a device that asks again replace its own request', () => {
    asks('r1', 'a', 'Alice');
    asks('r2', 'a', 'Alice');
    expect(incomingConnect()?.requestId).toBe('r2');
  });
});
