import { createEffect, onCleanup } from 'solid-js';

/** Makes a textarea as tall as its text is now. */
export function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  // What is scrolled out of sight, plus the borders.
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

/** Refits a textarea when its width changes, which rewraps its lines. */
export function refitOnWidth(el: HTMLTextAreaElement) {
  if (typeof ResizeObserver !== 'function') return;
  let width = 0;
  let frame = 0;
  const observer = new ResizeObserver(() => {
    if (el.clientWidth === width) return;
    width = el.clientWidth;
    // A hidden box measures nothing, and is refitted when it shows again. In
    // the next frame: resizing a box inside its own observer is an error.
    if (width) frame = requestAnimationFrame(() => fit(el));
  });
  observer.observe(el);
  onCleanup(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  });
}

/**
 * Keeps a textarea as tall as its text, so every line of a script is in view.
 * Use from a ref, with the value the box shows.
 */
export function fitHeight(el: HTMLTextAreaElement, value: () => string) {
  createEffect(() => {
    value();
    // Once the new value is in the box.
    queueMicrotask(() => fit(el));
  });
  refitOnWidth(el);
}
