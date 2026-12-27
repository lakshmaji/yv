import type { CmdState } from '../types';

export interface ExitBadge {
  text: string;
  tone: 'ok' | 'err' | 'stopped';
}

/** The badge above a command's output, once it has ended. */
export function exitBadge(s: Pick<CmdState, 'exitCode' | 'stopped'>): ExitBadge | null {
  if (s.exitCode === null) return null;
  if (s.exitCode === 0) return { text: 'exited 0', tone: 'ok' };
  // Stop kills with a signal, which exits -1 or 143 and read as a failure.
  if (s.stopped) return { text: 'stopped', tone: 'stopped' };
  return { text: `exited ${s.exitCode}`, tone: 'err' };
}
