// Requests to connect are answered one at a time, as offers are: another
// device's waits, so the prompt a code is being typed into cannot change under
// the user. A device asking again has given up on its last request, so the new
// one takes its place.

import { incomingConnect, setIncomingConnect } from '../store';
import type { IncomingConnect } from '../types';

let waiting: IncomingConnect[] = [];

export function connectAsked(req: IncomingConnect): void {
  const shown = incomingConnect();
  waiting = waiting.filter((w) => w.peerId !== req.peerId);
  if (!shown || shown.peerId === req.peerId) setIncomingConnect(req);
  else waiting.push(req);
}

/** A request that is over: answered, refused or timed out. */
export function connectClosed(requestId: string): void {
  waiting = waiting.filter((w) => w.requestId !== requestId);
  if (incomingConnect()?.requestId === requestId) setIncomingConnect(waiting.shift() ?? null);
}

/** A device that has gone cannot be let in. */
export function connectLost(peerId: string): void {
  waiting = waiting.filter((w) => w.peerId !== peerId);
  if (incomingConnect()?.peerId === peerId) setIncomingConnect(waiting.shift() ?? null);
}
