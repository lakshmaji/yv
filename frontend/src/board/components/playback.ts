// Driving a playing replay: how far it is from this frame to the next, which
// the scene draws the packet with. It holds its place while the board is not
// showing: the board stays mounted behind the other tab, and nobody sees it.
import { createEffect, createSignal, onCleanup, untrack } from 'solid-js';
import { frameInterval, type Timeline, type TimelineAction } from '../replay/timeline';

export function createPlayback(
  s: { timeline: () => Timeline; replay: (a: TimelineAction) => void },
  active: () => boolean,
  reduced: () => boolean,
): () => number {
  const [progress, setProgress] = createSignal(1);
  createEffect(() => {
    if (!s.timeline().playing || !active() || typeof requestAnimationFrame !== 'function') {
      setProgress(1);
      return;
    }
    let start = performance.now();
    let id = 0;
    let over = false;
    onCleanup(() => {
      over = true;
      cancelAnimationFrame(id);
    });
    const loop = (now: number) => {
      const t = (now - start) / frameInterval(untrack(s.timeline).speed);
      if (t >= 1) {
        start = now;
        // A tick re-runs this effect at once, which starts the next loop. This
        // one must end there: cancelling cannot reach the frame it is in.
        s.replay({ type: 'tick' });
        if (over) return;
        setProgress(reduced() ? 1 : 0);
      } else {
        setProgress(reduced() ? 1 : t);
      }
      id = requestAnimationFrame(loop);
    };
    setProgress(reduced() ? 1 : 0);
    id = requestAnimationFrame(loop);
  });
  return progress;
}
