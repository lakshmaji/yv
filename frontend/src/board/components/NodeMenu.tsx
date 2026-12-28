// The menu a right-click on a box opens in the levels view; boxActions.ts
// says what is in it.
import { createEffect, createSignal, For, on, onCleanup, onMount } from 'solid-js';
import type { Point } from '../render/geometry';
import { topDialog } from '../../lib/dialogs';

/**
 * Which box the menu is open on, and the handler a box's right-click calls.
 * Only a box `offered` says yes to gets the menu; any other keeps the
 * webview's own. Closes whenever `resetOn` reads something new.
 */
export function createNodeMenu(host: () => HTMLElement, offered: (id: string) => boolean, resetOn: () => unknown) {
  const [menu, setMenu] = createSignal<{ id: string; at: Point } | null>(null);
  createEffect(on(resetOn, () => setMenu(null), { defer: true }));
  const onMenu = (id: string, e: MouseEvent) => {
    if (!offered(id)) return false;
    e.preventDefault();
    let x = e.clientX, y = e.clientY;
    // The keyboard's menu key has no pointer: open it at the box instead.
    const box = (e.target as Element | null)?.closest('[data-node-id]');
    if (!x && !y && box) ({ left: x, top: y } = box.getBoundingClientRect());
    const r = host().getBoundingClientRect();
    setMenu({ id, at: { x: x - r.left, y: y - r.top } });
    return true;
  };
  return { menu, onMenu, close: () => setMenu(null) };
}

export interface NodeMenuProps {
  /** Top-left, in the canvas's own pixels. */
  at: Point;
  /** The canvas, which clips what overflows it: the menu stays inside. */
  within: () => HTMLElement;
  items: { label: string; onPick: () => void }[];
  onClose: () => void;
}

export default function NodeMenu(p: NodeMenuProps) {
  let el!: HTMLDivElement;
  // How far the menu may go before it would hang off the canvas's right and
  // bottom edges; measured once it is drawn.
  const [room, setRoom] = createSignal({ x: Infinity, y: Infinity });
  const at = () => ({ x: Math.max(0, Math.min(p.at.x, room().x)), y: Math.max(0, Math.min(p.at.y, room().y)) });
  onMount(() => {
    const area = p.within().getBoundingClientRect();
    const own = el.getBoundingClientRect();
    if (area.width && area.height) setRoom({ x: area.width - own.width, y: area.height - own.height });
    el.querySelector('button')?.focus();
    // A press anywhere else closes it, the next right-click included, which
    // then opens its own.
    const onDown = (e: PointerEvent) => {
      if (!el.contains(e.target as Node)) p.onClose();
    };
    // Escape closes the menu and only that: in the capture phase, so the
    // board's own Escape (leave the level) never sees it. Under a dialog or
    // the search, that keeps its Escape.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      p.onClose();
      if (topDialog()) return;
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    onCleanup(() => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    });
  });
  return (
    <div
      class="node-menu"
      role="menu"
      ref={el}
      style={{ left: `${at().x}px`, top: `${at().y}px` }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <For each={p.items}>
        {(item) => (
          <button
            role="menuitem"
            onClick={() => {
              item.onPick();
              p.onClose();
            }}
          >
            {item.label}
          </button>
        )}
      </For>
    </div>
  );
}
