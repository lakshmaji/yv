import { describe, expect, it } from 'vitest';
import type { Frame } from '../sim/trace';
import { inFlight } from './inflight';

const f = (lane: number, kind: Frame['kind'] = 'arrive', at = 'x'): Frame =>
  ({ index: 0, lane, t: 0, kind, at, packet: { id: 'p', lane } } as Frame);

describe('inFlight', () => {
  // Lane 0 publishes; lanes 1 and 2 consume; lane 1 finishes first.
  const frames = [
    f(0, 'start'), f(0, 'enqueue'), f(0, 'enqueue'),
    f(1, 'send', 'bus'), f(2, 'send', 'bus'), f(1, 'arrive', 'a'), f(2, 'arrive', 'b'),
    f(1, 'end', 'a'), f(0, 'end'), f(2, 'end', 'b'),
  ];
  const cases: { name: string; cursor: number; want: [number, string][] }[] = [
    { name: 'before any consumer started', cursor: 2, want: [] },
    { name: 'stepping lane 2: lane 0 and lane 1 are running', cursor: 4, want: [[0, 'enqueue'], [1, 'send']] },
    { name: 'each lane where it last was', cursor: 6, want: [[0, 'enqueue'], [1, 'arrive']] },
    { name: 'a finished lane drops out', cursor: 8, want: [[2, 'arrive']] },
    { name: 'the last frame: nothing else running', cursor: 9, want: [] },
    { name: 'past the end', cursor: 99, want: [] },
    { name: 'negative cursor', cursor: -1, want: [] },
  ];
  it.each(cases)('$name', ({ cursor, want }) => {
    expect(inFlight(frames, cursor).map((x) => [x.lane, x.kind])).toEqual(want);
  });

  it('an empty trace has nothing in flight', () => expect(inFlight([], 0)).toEqual([]));
});
