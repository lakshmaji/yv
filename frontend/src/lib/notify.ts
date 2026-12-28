// Messages to the user. The webview's own alert() shows nothing on macOS, where
// the Wails view implements no dialog panel, so the app draws them itself.
import { createSignal } from 'solid-js';

const [queue, setQueue] = createSignal<string[]>([]);

/** The message showing now, if any. */
export const notice = (): string | undefined => queue()[0];

/** Shows a message until the user dismisses it; later ones queue behind it. */
export function notify(message: string): void {
  setQueue((q) => [...q, message]);
}

export function dismissNotice(): void {
  setQueue((q) => q.slice(1));
}
