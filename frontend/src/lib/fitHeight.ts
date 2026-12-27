import { createEffect } from 'solid-js';

/**
 * Keeps a textarea as tall as its text, so every line of a script is in view.
 * Use from a ref, with the value the box shows.
 */
export function fitHeight(el: HTMLTextAreaElement, value: () => string) {
  createEffect(() => {
    value();
    // Once the new value is in the box.
    queueMicrotask(() => {
      el.style.height = 'auto';
      // What is scrolled out of sight, plus the borders.
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    });
  });
}
