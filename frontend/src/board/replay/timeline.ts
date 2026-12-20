// The time machine: a pure reducer over a cursor into a precomputed trace.
// Because every frame already exists, stepping back costs the same as
// stepping forward, and pausing, scrubbing or jumping is an index change.
export interface Timeline {
  cursor: number;
  length: number;
  playing: boolean;
  speed: number;
  loop: boolean;
}

export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

export type TimelineAction =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'stepForward' }
  | { type: 'stepBack' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'jumpTo'; index: number }
  | { type: 'setSpeed'; speed: number }
  | { type: 'toggleLoop' }
  /** One playback beat; does nothing while paused. */
  | { type: 'tick' }
  /**
   * A new trace. keepCursor is the hot re-run: after editing a transform the
   * trace is recomputed and the cursor stays where the user was looking.
   */
  | { type: 'load'; length: number; keepCursor?: boolean };

export function initialTimeline(length = 0): Timeline {
  return { cursor: 0, length, playing: false, speed: 1, loop: false };
}

const clamp = (i: number, length: number) => Math.max(0, Math.min(Math.trunc(i), Math.max(0, length - 1)));
const atEnd = (s: Timeline) => s.cursor >= s.length - 1;

export function timelineReducer(s: Timeline, a: TimelineAction): Timeline {
  switch (a.type) {
    case 'play':
      if (s.length === 0) return s;
      // Play from the end starts over, like any media player.
      return { ...s, playing: true, cursor: atEnd(s) ? 0 : s.cursor };
    case 'pause':
      return { ...s, playing: false };
    case 'toggle':
      return timelineReducer(s, { type: s.playing ? 'pause' : 'play' });
    case 'stepForward':
      return { ...s, playing: false, cursor: clamp(s.cursor + 1, s.length) };
    case 'stepBack':
      return { ...s, playing: false, cursor: clamp(s.cursor - 1, s.length) };
    case 'first':
      return { ...s, playing: false, cursor: 0 };
    case 'last':
      return { ...s, playing: false, cursor: clamp(s.length - 1, s.length) };
    case 'jumpTo':
      return { ...s, playing: false, cursor: clamp(a.index, s.length) };
    case 'setSpeed':
      return SPEEDS.includes(a.speed as (typeof SPEEDS)[number]) ? { ...s, speed: a.speed } : s;
    case 'toggleLoop':
      return { ...s, loop: !s.loop };
    case 'tick':
      if (!s.playing) return s;
      if (!atEnd(s)) return { ...s, cursor: s.cursor + 1 };
      return s.loop ? { ...s, cursor: 0 } : { ...s, playing: false };
    case 'load':
      return {
        ...s,
        length: a.length,
        cursor: a.keepCursor ? clamp(s.cursor, a.length) : 0,
        playing: a.keepCursor ? s.playing && a.length > 0 : false,
      };
  }
}

/** Milliseconds between playback beats. */
export function frameInterval(speed: number): number {
  return Math.round(700 / speed);
}
