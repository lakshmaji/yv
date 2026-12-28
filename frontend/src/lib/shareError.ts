// Go returns a share's errors verbatim, which are accurate but unreadable
// ("stream reset", "context deadline exceeded"). The ones a person can act on
// are said in their words; anything else is passed through rather than
// swallowed.

/** The refusals Go names, whole: see internal/share/transfer.go. */
const REFUSALS: ReadonlyMap<string, string> = new Map([
  ['that device is running an older version of yv', 'That device is running an older version of yv.'],
  // The connection lapsed between connecting and sending — the fix is to start
  // again, which is a different instruction from "they said no".
  ['not connected to that device', 'The connection expired. Close this and connect again.'],
  ['the other device declined the transfer', 'They declined the transfer.'],
  ['the other device did not answer', 'They did not respond in time.'],
]);

/**
 * The steps Go names before what the network said. Only these are read for a
 * cause: a file's own error starts with the file's name, which may say
 * anything, "connect" and "reset" included.
 */
const NETWORK_STEP = /^(open stream|send offer|await response|write payload|flush payload|close write|await confirmation|send header for|sending)\b/;

export function friendlyShareError(raw: string): string {
  const lower = raw.toLowerCase();
  const refusal = REFUSALS.get(lower);
  if (refusal) return refusal;
  if (!NETWORK_STEP.test(lower)) return raw;
  if (lower.includes('deadline') || lower.includes('timeout')) return 'They did not respond in time.';
  if (lower.includes('reset') || lower.includes('connect') || lower.includes('eof')) {
    return 'Connection lost — that device may have gone offline.';
  }
  return raw;
}
