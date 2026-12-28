// A dialog that opens on its own can appear under a click already on its way.
// Its main button waits a moment, so that click does not press it.
import { createSignal, onCleanup } from 'solid-js';

export const ARM_MS = 500;

/** `armed` reads false for ARM_MS after each `arm`. */
export function createArming() {
  const [armed, setArmed] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    setArmed(false);
    clearTimeout(timer);
    timer = setTimeout(() => setArmed(true), ARM_MS);
  };
  onCleanup(() => clearTimeout(timer));
  return { armed, arm };
}
