// What happens to the prompt for a nearby device's offer.

import {
  incomingShare, setIncomingBusy, setIncomingError,
  setIncomingResult, setIncomingShare, setRecvProgress,
} from '../store';
import type { IncomingShare } from '../types';
import { notify } from './notify';

export function offerArrived(offer: IncomingShare): void {
  show(offer);
}

/** The device that sent it is no longer waiting for an answer. */
export function offerExpired(transferId: string): void {
  if (incomingShare()?.transferId === transferId) fail('This offer expired before it was answered.');
}

export function offerFailed(e: { transferId: string; message: string }): void {
  if (incomingShare()?.transferId === e.transferId) fail(e.message);
  // Refused before anyone was asked, such as one too large for the disk.
  else notify(e.message);
}

export function closeOffer(): void {
  show(null);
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
