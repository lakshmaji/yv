// Which other lanes are mid-flight at a frame: what makes a fan-out look
// parallel. The cursor's frame is the packet being stepped; every other lane
// that has started and not ended by then is drawn too, where it last was.
import type { Frame } from '../sim/trace';

/** The latest frame of each other lane that is still running at the cursor, in lane order. */
export function inFlight(frames: readonly Frame[], cursor: number): Frame[] {
  const current = frames[cursor];
  if (!current) return [];
  const last = new Map<number, Frame>();
  for (let i = 0; i <= cursor && i < frames.length; i++) last.set(frames[i].lane, frames[i]);
  return [...last.values()]
    .filter((f) => f.lane !== current.lane && f.kind !== 'end')
    .sort((a, b) => a.lane - b.lane);
}
