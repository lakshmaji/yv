import { describe, expect, it } from 'vitest';
import { friendlyShareError } from './shareError';

const LOST = 'Connection lost — that device may have gone offline.';
const SLOW = 'They did not respond in time.';

describe('friendlyShareError', () => {
  const cases: { name: string; raw: string; want: string }[] = [
    { name: 'an expired connection', raw: 'not connected to that device', want: 'The connection expired. Close this and connect again.' },
    { name: 'a declined transfer', raw: 'the other device declined the transfer', want: 'They declined the transfer.' },
    { name: 'nobody answering', raw: 'the other device did not answer', want: SLOW },
    { name: 'an older version', raw: 'that device is running an older version of yv', want: 'That device is running an older version of yv.' },
    { name: 'a reset while waiting', raw: 'await response: stream reset', want: LOST },
    { name: 'a dial that fails', raw: 'open stream: all dials failed: connect: connection refused', want: LOST },
    { name: 'an end of stream while confirming', raw: 'await confirmation: EOF', want: LOST },
    { name: 'a file that stalls', raw: 'sending build.zip: context deadline exceeded', want: SLOW },
    { name: 'a file too big, named for connecting', raw: 'connect-demo.mp4 is 600.0 MB — 500.0 MB at most per file', want: 'connect-demo.mp4 is 600.0 MB — 500.0 MB at most per file' },
    { name: 'a folder named for connecting', raw: 'connectors is a folder — pick files', want: 'connectors is a folder — pick files' },
    { name: 'an unreadable file named for resetting', raw: 'reset.log: permission denied', want: 'reset.log: permission denied' },
    { name: 'a file that grew, named for timeouts', raw: 'timeouts.log changed while it was being sent', want: 'timeouts.log changed while it was being sent' },
    { name: 'no room on the other device', raw: 'not enough space on that device', want: 'not enough space on that device' },
  ];

  it.each(cases)('says $name', ({ raw, want }) => {
    expect(friendlyShareError(raw)).toBe(want);
  });
});
