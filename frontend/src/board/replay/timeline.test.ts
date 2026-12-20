import { describe, expect, it } from 'vitest';
import { frameInterval, initialTimeline, timelineReducer, type Timeline, type TimelineAction } from './timeline';

const at = (cursor: number, extra: Partial<Timeline> = {}): Timeline => ({ ...initialTimeline(10), cursor, ...extra });

describe('timelineReducer', () => {
  const cases: { name: string; from: Timeline; action: TimelineAction; want: Partial<Timeline> }[] = [
    { name: 'play from the middle', from: at(4), action: { type: 'play' }, want: { playing: true, cursor: 4 } },
    { name: 'play from the end restarts', from: at(9), action: { type: 'play' }, want: { playing: true, cursor: 0 } },
    { name: 'play with nothing loaded', from: initialTimeline(0), action: { type: 'play' }, want: { playing: false } },
    { name: 'pause keeps the cursor', from: at(4, { playing: true }), action: { type: 'pause' }, want: { playing: false, cursor: 4 } },
    { name: 'resume continues where paused', from: at(4), action: { type: 'toggle' }, want: { playing: true, cursor: 4 } },
    { name: 'toggle pauses when playing', from: at(4, { playing: true }), action: { type: 'toggle' }, want: { playing: false } },
    { name: 'step forward pauses', from: at(4, { playing: true }), action: { type: 'stepForward' }, want: { cursor: 5, playing: false } },
    { name: 'step forward at end stays', from: at(9), action: { type: 'stepForward' }, want: { cursor: 9 } },
    { name: 'step back', from: at(4), action: { type: 'stepBack' }, want: { cursor: 3 } },
    { name: 'step back at start stays', from: at(0), action: { type: 'stepBack' }, want: { cursor: 0 } },
    { name: 'first', from: at(6, { playing: true }), action: { type: 'first' }, want: { cursor: 0, playing: false } },
    { name: 'last', from: at(2), action: { type: 'last' }, want: { cursor: 9 } },
    { name: 'jumpTo', from: at(0), action: { type: 'jumpTo', index: 7 }, want: { cursor: 7 } },
    { name: 'jumpTo past the end clamps', from: at(0), action: { type: 'jumpTo', index: 99 }, want: { cursor: 9 } },
    { name: 'jumpTo negative clamps', from: at(5), action: { type: 'jumpTo', index: -3 }, want: { cursor: 0 } },
    { name: 'jumpTo fractional truncates', from: at(0), action: { type: 'jumpTo', index: 3.7 }, want: { cursor: 3 } },
    { name: 'setSpeed to a known speed', from: at(0), action: { type: 'setSpeed', speed: 2 }, want: { speed: 2 } },
    { name: 'setSpeed to an unknown speed is ignored', from: at(0), action: { type: 'setSpeed', speed: 3 }, want: { speed: 1 } },
    { name: 'toggleLoop', from: at(0), action: { type: 'toggleLoop' }, want: { loop: true } },
    { name: 'tick while paused does nothing', from: at(3), action: { type: 'tick' }, want: { cursor: 3 } },
    { name: 'tick advances', from: at(3, { playing: true }), action: { type: 'tick' }, want: { cursor: 4, playing: true } },
    { name: 'tick at end stops', from: at(9, { playing: true }), action: { type: 'tick' }, want: { cursor: 9, playing: false } },
    { name: 'tick at end loops', from: at(9, { playing: true, loop: true }), action: { type: 'tick' }, want: { cursor: 0, playing: true } },
    { name: 'load resets', from: at(7, { playing: true }), action: { type: 'load', length: 20 }, want: { cursor: 0, length: 20, playing: false } },
    { name: 'load keeping the cursor (hot re-run)', from: at(7, { playing: true }), action: { type: 'load', length: 20, keepCursor: true },
      want: { cursor: 7, length: 20, playing: true } },
    { name: 'hot re-run into a shorter trace clamps', from: at(7), action: { type: 'load', length: 4, keepCursor: true }, want: { cursor: 3 } },
    { name: 'hot re-run into an empty trace', from: at(7, { playing: true }), action: { type: 'load', length: 0, keepCursor: true },
      want: { cursor: 0, playing: false } },
  ];
  it.each(cases)('$name', ({ from, action, want }) => {
    const before = { ...from };
    expect(timelineReducer(from, action)).toMatchObject(want);
    expect(from, 'state must not be mutated').toEqual(before);
  });

  it('plays a whole trace with ticks', () => {
    let s = timelineReducer(initialTimeline(4), { type: 'play' });
    const seen = [s.cursor];
    while (s.playing) {
      s = timelineReducer(s, { type: 'tick' });
      seen.push(s.cursor);
    }
    expect(seen).toEqual([0, 1, 2, 3, 3]);
  });
});

describe('frameInterval', () => {
  const cases = [
    { speed: 1, want: 700 },
    { speed: 2, want: 350 },
    { speed: 0.5, want: 1400 },
    { speed: 4, want: 175 },
  ];
  it.each(cases)('speed $speed → $want ms', ({ speed, want }) => expect(frameInterval(speed)).toBe(want));
});
