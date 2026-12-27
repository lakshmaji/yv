import { describe, expect, it } from 'vitest';
import { exitBadge, type ExitBadge } from './exitBadge';

describe('the badge of an ended command', () => {
  it.each<{ name: string; exitCode: number | null; stopped: boolean; badge: ExitBadge | null }>([
    { name: 'none while it has not ended', exitCode: null, stopped: true, badge: null },
    { name: 'success', exitCode: 0, stopped: false, badge: { text: 'exited 0', tone: 'ok' } },
    { name: 'a stopped run that exited cleanly', exitCode: 0, stopped: true, badge: { text: 'exited 0', tone: 'ok' } },
    { name: 'a failure', exitCode: 2, stopped: false, badge: { text: 'exited 2', tone: 'err' } },
    { name: 'killed by Stop', exitCode: -1, stopped: true, badge: { text: 'stopped', tone: 'stopped' } },
    { name: 'a shell reporting the signal', exitCode: 143, stopped: true, badge: { text: 'stopped', tone: 'stopped' } },
  ])('$name', ({ exitCode, stopped, badge }) => {
    expect(exitBadge({ exitCode, stopped })).toEqual(badge);
  });
});
