// How wide the board's side panels are and how tall the replay log is. Kept in
// memory, like the runner view's columns, and dragged with PanelResizer.
import { createSignal } from 'solid-js';
import type { BoardSide } from '../../types';

/** The size each panel starts at, and the range a drag keeps it in. */
export const PANEL_SIZES: Record<BoardSide, { initial: number; min: number; max: number }> = {
  left: { initial: 220, min: 180, max: 420 },
  right: { initial: 300, min: 240, max: 520 },
  bottom: { initial: 200, min: 100, max: 520 },
};

const KEY_STEP = 16;

export function clampSize(side: BoardSide, px: number): number {
  const { min, max } = PANEL_SIZES[side];
  return Math.round(Math.min(max, Math.max(min, px)));
}

/** The size after the handle moved by (dx, dy): each panel grows toward the canvas. */
export function dragSize(side: BoardSide, start: number, dx: number, dy: number): number {
  const grow = side === 'left' ? dx : side === 'right' ? -dx : -dy;
  return clampSize(side, start + grow);
}

const KEY_MOVES: Record<BoardSide, Record<string, readonly [number, number]>> = {
  left: { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0] },
  right: { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0] },
  bottom: { ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] },
};

/** How far an arrow key moves a panel's handle, as a drag would; null for any other key. */
export function keyMove(side: BoardSide, key: string): readonly [number, number] | null {
  return KEY_MOVES[side][key] ?? null;
}

export interface PanelSizes {
  size: (side: BoardSide) => number;
  set: (side: BoardSide, px: number) => void;
  reset: (side: BoardSide) => void;
}

export function createPanelSizes(): PanelSizes {
  const signals = {
    left: createSignal(PANEL_SIZES.left.initial),
    right: createSignal(PANEL_SIZES.right.initial),
    bottom: createSignal(PANEL_SIZES.bottom.initial),
  };
  return {
    size: (side) => signals[side][0](),
    set: (side, px) => { signals[side][1](clampSize(side, px)); },
    reset: (side) => { signals[side][1](PANEL_SIZES[side].initial); },
  };
}
