import { describe, expect, it } from 'vitest';
import { exitBadge, runTime, type ExitBadge } from './exitBadge';

describe('the badge of an ended command', () => {
  it.each<{ name: string; exitCode: number | null; stopped: boolean; tookMs?: number; badge: ExitBadge | null }>([
    { name: 'none while it has not ended', exitCode: null, stopped: true, badge: null },
    { name: 'success', exitCode: 0, stopped: false, badge: { text: 'exited 0', tone: 'ok' } },
    { name: 'a stopped run that exited cleanly', exitCode: 0, stopped: true, badge: { text: 'exited 0', tone: 'ok' } },
    { name: 'a failure', exitCode: 2, stopped: false, badge: { text: 'exited 2', tone: 'err' } },
    { name: 'killed by Stop', exitCode: -1, stopped: true, badge: { text: 'stopped', tone: 'stopped' } },
    { name: 'a shell reporting the signal', exitCode: 143, stopped: true, badge: { text: 'stopped', tone: 'stopped' } },
    { name: 'with how long it took', exitCode: 1, stopped: false, tookMs: 4230, badge: { text: 'exited 1 · 4.2s', tone: 'err' } },
    { name: 'stopped, after how long', exitCode: -1, stopped: true, tookMs: 245_000, badge: { text: 'stopped · 4m 05s', tone: 'stopped' } },
  ])('$name', ({ exitCode, stopped, tookMs, badge }) => {
    expect(exitBadge({ exitCode, stopped, tookMs })).toEqual(badge);
  });
});

describe('runTime', () => {
  it.each([
    { ms: 0, want: '0ms' },
    { ms: 999.7, want: '999ms' },
    { ms: 1000, want: '1.0s' },
    { ms: 9999, want: '9.9s' },
    { ms: 59_999, want: '59s' },
    { ms: 60_000, want: '1m 00s' },
    { ms: 3_599_999, want: '59m 59s' },
    { ms: 3_720_000, want: '1h 02m' },
  ])('$ms ms is $want', ({ ms, want }) => {
    expect(runTime(ms)).toBe(want);
  });
});
