import { onCleanup } from 'solid-js';

/**
 * Keeps --list-height on el, for what is inside to fit it. Not a CSS size
 * container: older WebKit makes one the frame of `position: fixed`, which
 * would trap a maximized terminal inside the list.
 */
export function trackListHeight(el: HTMLElement) {
  if (typeof ResizeObserver !== 'function') return;
  const observer = new ResizeObserver(([entry]) => el.style.setProperty('--list-height', `${entry.contentRect.height}px`));
  observer.observe(el);
  onCleanup(() => observer.disconnect());
}
