// Following output as it arrives: the end of a scrolled box stays in view until
// the user scrolls away from it.

export interface ScrollBox {
  scrollTop: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}

/** How near the end still counts as there, for rounded scroll positions. */
const SLACK = 8;

export function createFollow(box: () => ScrollBox | undefined) {
  let following = true;
  let height = 0;
  function toEnd() {
    const el = box();
    if (!el || !following) return;
    el.scrollTop = el.scrollHeight;
    height = el.clientHeight;
  }
  return {
    /** New content has arrived. */
    grew: toEnd,
    /** The box changed size, which changes what is in view. */
    resized() {
      height = box()?.clientHeight ?? 0;
      toEnd();
    },
    /** Scrolling away from the end stops following; back to it resumes. */
    scrolled() {
      const el = box();
      if (!el) return;
      if (el.scrollHeight - el.clientHeight - el.scrollTop <= SLACK) following = true;
      // A move that comes with a new size is the box's doing, not the user's.
      else if (el.clientHeight === height) following = false;
    },
    /** The content starts over. */
    restart() {
      following = true;
    },
  };
}
