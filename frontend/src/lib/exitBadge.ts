import type { CmdState } from '../types';

export interface ExitBadge {
  text: string;
  tone: 'ok' | 'err' | 'stopped';
}

/** A run's length as a person reads it: 45ms, 4.2s, 12s, 4m 05s, 1h 02m. */
export function runTime(ms: number): string {
  if (ms < 1000) return `${Math.floor(ms)}ms`;
  if (ms < 10_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`;
  const s = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${two(s % 60)}s`;
  return `${Math.floor(s / 3600)}h ${two(Math.floor((s % 3600) / 60))}m`;
}

/** The badge above a command's output, once it has ended. */
export function exitBadge(s: Pick<CmdState, 'exitCode' | 'stopped' | 'tookMs'>): ExitBadge | null {
  if (s.exitCode === null) return null;
  const took = s.tookMs === undefined ? '' : ` · ${runTime(s.tookMs)}`;
  if (s.exitCode === 0) return { text: `exited 0${took}`, tone: 'ok' };
  // Stop kills with a signal, which exits -1 or 143 and read as a failure.
  if (s.stopped) return { text: `stopped${took}`, tone: 'stopped' };
  return { text: `exited ${s.exitCode}${took}`, tone: 'err' };
}
