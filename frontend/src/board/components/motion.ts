// Script animations are not cancelled by prefers-reduced-motion or the
// .no-motion class the way CSS keyframes are, so they ask here, and keep
// asking: the OS setting can change while the app is open (same contract as
// Drone.tsx and Splash.tsx).
import { createSignal, onCleanup } from 'solid-js';

export function createReducedMotion(): () => boolean {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const [os, setOs] = createSignal(!!mq?.matches);
  const onChange = (e: MediaQueryListEvent) => setOs(e.matches);
  mq?.addEventListener?.('change', onChange);
  onCleanup(() => mq?.removeEventListener?.('change', onChange));
  return () => os() || document.body.classList.contains('no-motion');
}
