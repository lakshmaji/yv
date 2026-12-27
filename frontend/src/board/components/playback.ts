// Driving a playing replay: how far it is from this frame to the next, which
// the scene draws the packet with.
import { createEffect, createSignal, onCleanup, untrack } from 'solid-js';
import { frameInterval, type Timeline, type TimelineAction } from '../replay/timeline';

export function createPlayback(
  s: { timeline: () => Timeline; replay: (a: TimelineAction) => void },
  reduced: () => boolean,
): () => number {
  const [progress, setProgress] = createSignal(1);
  createEffect(() => {
    if (!s.timeline().playing || typeof requestAnimationFrame !== 'function') {
      setProgress(1);
      return;
    }
    let start = performance.now();
    let id = 0;
    const loop = (now: number) => {
      const t = (now - start) / frameInterval(untrack(s.timeline).speed);
      if (t >= 1) {
        start = now;
        s.replay({ type: 'tick' });
        setProgress(reduced() ? 1 : 0);
      } else {
        setProgress(reduced() ? 1 : t);
      }
      id = requestAnimationFrame(loop);
    };
    setProgress(reduced() ? 1 : 0);
    id = requestAnimationFrame(loop);
    onCleanup(() => cancelAnimationFrame(id));
  });
  return progress;
}
