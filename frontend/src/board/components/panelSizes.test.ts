import { describe, expect, it } from 'vitest';
import type { BoardSide } from '../../types';
import { clampSize, createPanelSizes, dragSize, initialSize, keyMove } from './panelSizes';

describe('clampSize', () => {
  const cases: { name: string; side: BoardSide; px: number; want: number }[] = [
    { name: 'inside the range is kept', side: 'left', px: 260, want: 260 },
    { name: 'a narrower drag stops at the minimum', side: 'left', px: 40, want: 180 },
    { name: 'a wider drag stops at the maximum', side: 'left', px: 900, want: 420 },
    { name: 'the inspector has its own range', side: 'right', px: 900, want: 520 },
    { name: 'the replay log its own', side: 'bottom', px: 0, want: 100 },
    { name: 'pixels are whole', side: 'right', px: 300.6, want: 301 },
  ];
  it.each(cases)('$name', ({ side, px, want }) => {
    expect(clampSize(side, px)).toBe(want);
  });
});

describe('dragSize', () => {
  const cases: { name: string; side: BoardSide; dx: number; dy: number; want: number }[] = [
    { name: 'the left panel grows as its handle moves right', side: 'left', dx: 30, dy: 99, want: 330 },
    { name: 'and shrinks to the left', side: 'left', dx: -30, dy: 0, want: 270 },
    { name: 'the inspector grows as its handle moves left', side: 'right', dx: -30, dy: 99, want: 330 },
    { name: 'the replay log grows as its handle moves up', side: 'bottom', dx: 99, dy: -30, want: 330 },
  ];
  it.each(cases)('$name', ({ side, dx, dy, want }) => {
    expect(dragSize(side, 300, dx, dy)).toBe(want);
  });
});

describe('keyMove', () => {
  const cases: { name: string; side: BoardSide; key: string; want: readonly [number, number] | null }[] = [
    { name: 'right arrow on the left panel', side: 'left', key: 'ArrowRight', want: [16, 0] },
    { name: 'left arrow on the inspector', side: 'right', key: 'ArrowLeft', want: [-16, 0] },
    { name: 'up arrow on the replay log', side: 'bottom', key: 'ArrowUp', want: [0, -16] },
    { name: 'an arrow along the handle does nothing', side: 'left', key: 'ArrowUp', want: null },
    { name: 'other keys are left alone', side: 'bottom', key: ' ', want: null },
  ];
  it.each(cases)('$name', ({ side, key, want }) => {
    expect(keyMove(side, key)).toEqual(want);
  });
});

describe('initialSize', () => {
  const cases: { name: string; side: BoardSide; height: number; want: number }[] = [
    { name: 'the replay log at full size in a usual window', side: 'bottom', height: 800, want: 200 },
    { name: 'shorter at the smallest window', side: 'bottom', height: 600, want: 150 },
    { name: 'never below its minimum', side: 'bottom', height: 300, want: 100 },
    { name: 'the side panels keep their width', side: 'left', height: 600, want: 220 },
  ];
  it.each(cases)('$name', ({ side, height, want }) => {
    expect(initialSize(side, height)).toBe(want);
  });
});

describe('createPanelSizes', () => {
  it('starts at the defaults, keeps each size in range and resets one at a time', () => {
    const sizes = createPanelSizes();
    expect([sizes.size('left'), sizes.size('right'), sizes.size('bottom')]).toEqual([220, 300, 200]);
    sizes.set('left', 1000);
    sizes.set('right', 400);
    expect([sizes.size('left'), sizes.size('right')]).toEqual([420, 400]);
    sizes.reset('left');
    expect([sizes.size('left'), sizes.size('right')]).toEqual([220, 400]);
  });
});
