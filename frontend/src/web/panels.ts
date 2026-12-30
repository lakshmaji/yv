// Which of the board's side panels are folded, kept in localStorage: the web's
// answer to the desktop's settings.json.
import { createSignal } from 'solid-js';
import { settingsPanels, type PanelControl } from '../board/components/panels';
import type { BoardSide } from '../types';

export const PANELS_KEY = 'yv-board-collapsed';

export function storedPanels(storage: Pick<Storage, 'getItem' | 'setItem'>): PanelControl {
  const read = (): BoardSide[] => {
    try {
      const saved: unknown = JSON.parse(storage.getItem(PANELS_KEY) ?? '[]');
      return Array.isArray(saved) ? (saved as BoardSide[]) : [];
    } catch {
      return [];
    }
  };
  const [list, setList] = createSignal(read());
  return settingsPanels(list, setList, async (next) => storage.setItem(PANELS_KEY, JSON.stringify(next)));
}
