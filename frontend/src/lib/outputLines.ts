// A command's output on its way to the screen. A chatty build prints thousands
// of lines a second, and each redraw copies and diffs everything kept, so lines
// are gathered and added a few times a second rather than one at a time.

import type { CmdState } from '../types';

/** The most output kept for one command; older lines are counted, not kept. */
export const MAX_LINES = 5000;
/** Trimmed only once this far past it, not on every line. */
const TRIM_BATCH = 500;
/** How long lines are gathered before they are shown. */
export const GATHER_MS = 50;
/** Shown at once when this many are waiting, even if timers are throttled. */
export const GATHER_MAX = 1000;

export function appendLines(s: CmdState, fresh: string[]): CmdState {
  let lines = s.lines.concat(fresh);
  let trimmedCount = s.trimmedCount;
  if (lines.length > MAX_LINES + TRIM_BATCH) {
    const excess = lines.length - MAX_LINES;
    lines = lines.slice(excess);
    trimmedCount += excess;
  }
  return { ...s, lines, trimmedCount };
}

export function gatherLines(take: (lines: string[]) => void) {
  let lines: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!lines.length) return;
    const fresh = lines;
    lines = [];
    take(fresh);
  };

  return {
    add(line: string) {
      lines.push(line);
      if (lines.length >= GATHER_MAX) flush();
      else timer ??= setTimeout(flush, GATHER_MS);
    },
    /** Shows what is waiting now, as before a run's exit is shown. */
    flush,
    /** Forgets what is waiting, for a run whose output is no longer wanted. */
    drop() {
      lines = [];
      flush();
    },
  };
}
