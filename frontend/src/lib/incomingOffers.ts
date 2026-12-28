// Offers from nearby devices are answered one at a time: a second one waits, so
// what is about to be accepted cannot be swapped under the pointer.

import {
  incomingError, incomingResult, incomingShare, setIncomingBusy, setIncomingError,
  setIncomingResult, setIncomingShare, setRecvProgress,
} from '../store';
import type { IncomingShare } from '../types';
import { notify } from './notify';

const waiting: IncomingShare[] = [];

export function offerArrived(offer: IncomingShare): void {
  // One whose outcome is shown has been answered, so it can give way.
  if (incomingShare() && !incomingResult() && !incomingError()) waiting.push(offer);
  else show(offer);
}

/** The device that sent it is no longer waiting for an answer. */
export function offerExpired(transferId: string): void {
  const queued = waiting.findIndex((o) => o.transferId === transferId);
  if (queued >= 0) waiting.splice(queued, 1);
  else if (incomingShare()?.transferId === transferId) fail('This offer expired before it was answered.');
}

export function offerFailed(e: { transferId: string; message: string }): void {
  if (incomingShare()?.transferId === e.transferId) fail(e.message);
  // Refused before anyone was asked, such as one too large for the disk.
  else notify(e.message);
}

/** Closes the prompt, and shows the next offer that is waiting. */
export function closeOffer(): void {
  show(waiting.shift() ?? null);
}

function show(offer: IncomingShare | null): void {
  setIncomingBusy(false);
  setIncomingResult(null);
  setIncomingError(null);
  setRecvProgress(null);
  setIncomingShare(offer);
}

function fail(message: string): void {
  setIncomingBusy(false);
  setRecvProgress(null);
  setIncomingError(message);
}
