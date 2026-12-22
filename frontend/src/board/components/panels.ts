// Which of the board's side panels are folded away. The workspace only sees
// a PanelControl, so tests drive it with a local signal and the app backs it
// with the user's settings (persisted by Go, like every other preference).
import { createSignal } from 'solid-js';
import { logWarn } from '../../lib/logger';
import type { BoardSide } from '../../types';

export const BOARD_SIDES: readonly BoardSide[] = ['left', 'right', 'bottom'];

export interface PanelControl {
  collapsed: (side: BoardSide) => boolean;
  toggle: (side: BoardSide) => void;
}

/** The list with one side flipped, in canonical order, unknown entries dropped. */
export function toggleSide(list: readonly string[] | undefined, side: BoardSide): BoardSide[] {
  const set = new Set((list ?? []).filter((s): s is BoardSide => (BOARD_SIDES as readonly string[]).includes(s)));
  if (set.has(side)) set.delete(side);
  else set.add(side);
  return BOARD_SIDES.filter((s) => set.has(s));
}

/** In memory only: for tests and anywhere without settings. */
export function localPanels(initial: BoardSide[] = []): PanelControl {
  const [list, setList] = createSignal<BoardSide[]>(initial);
  return {
    collapsed: (side) => list().includes(side),
    toggle: (side) => setList(toggleSide(list(), side)),
  };
}

/**
 * Backed by a settings signal; each toggle updates it at once and then
 * persists, so the panel moves without waiting on Go.
 */
export function settingsPanels(
  get: () => BoardSide[] | undefined,
  set: (next: BoardSide[]) => void,
  save: (next: BoardSide[]) => Promise<unknown>,
): PanelControl {
  return {
    collapsed: (side) => (get() ?? []).includes(side),
    toggle: (side) => {
      const next = toggleSide(get(), side);
      set(next);
      save(next).catch((e) => logWarn('[board] could not save panel layout', e));
    },
  };
}

/**
 * Adapts a Go binding that answers "ok" or "error: …" into a save that
 * rejects on anything but "ok".
 */
export function requireOk(call: (next: BoardSide[]) => Promise<string>): (next: BoardSide[]) => Promise<void> {
  return async (next) => {
    const res = await call(next);
    if (res !== 'ok') throw new Error(res);
  };
}
