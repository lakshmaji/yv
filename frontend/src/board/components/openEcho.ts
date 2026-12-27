// The rest of a double-click after its first click has opened a box. The level
// under the pointer is a new one by then, so the second click would open a box
// there too, or pick one of its arrows.

/** macOS's default double-click time, and how far the second press may stray. */
const DOUBLE_CLICK_MS = 500;
const SLOP_PX = 6;

type Press = { clientX: number; clientY: number };

export function createOpenEcho(now: () => number = () => performance.now()) {
  let last: { t: number; x: number; y: number } | null = null;
  return {
    /** A click at e opened a level. A keyboard's (detail 0) has no second. */
    opened(e: Press & { detail: number }) {
      if (e.detail > 0) last = { t: now(), x: e.clientX, y: e.clientY };
    },
    /** Whether a click at e is still part of the one that opened. */
    swallows(e: Press): boolean {
      return !!last && now() - last.t < DOUBLE_CLICK_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= SLOP_PX;
    },
  };
}
