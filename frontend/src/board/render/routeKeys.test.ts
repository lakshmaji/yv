import { describe, expect, it } from 'vitest';
import type { EdgeEdit } from './connector';
import { routeKey, type RouteHandle } from './routeKeys';

// Box a at (0,0) 100×50, box b at (300,0) 100×50; a straight arrow with one
// corner at (200,100), and a bent one with a vertical middle run at x = 200.
const a = { x: 0, y: 0, w: 100, h: 50 };
const b = { x: 300, y: 0, w: 100, h: 50 };
const straight: EdgeEdit = {
  relationId: 'r', style: 'straight', a, b, manual: true,
  controls: [{ x: 100, y: 25 }, { x: 200, y: 100 }, { x: 300, y: 25 }],
  path: [{ x: 100, y: 25 }, { x: 200, y: 100 }, { x: 300, y: 25 }],
  pins: { from: false, to: false },
};
const bent: EdgeEdit = {
  relationId: 'r', style: 'orthogonal', a, b, manual: true,
  controls: [{ x: 100, y: 25 }, { x: 200, y: 25 }, { x: 200, y: 40 }, { x: 300, y: 40 }],
  path: [{ x: 100, y: 25 }, { x: 200, y: 25 }, { x: 200, y: 40 }, { x: 300, y: 40 }],
  pins: { from: false, to: false },
};

describe('routeKey', () => {
  const cases: {
    name: string;
    ed: EdgeEdit;
    h: RouteHandle;
    key: string;
    shift?: boolean;
    want: { controls: { x: number; y: number }[]; pins: { from: boolean; to: boolean } } | null;
  }[] = [
    {
      name: 'an arrow key nudges a corner',
      ed: straight, h: { kind: 'corner', i: 1 }, key: 'ArrowRight',
      want: { controls: [{ x: 100, y: 25 }, { x: 208, y: 100 }, { x: 300, y: 25 }], pins: { from: false, to: false } },
    },
    {
      name: 'with Shift, by one unit',
      ed: straight, h: { kind: 'corner', i: 1 }, key: 'ArrowUp', shift: true,
      want: { controls: [{ x: 100, y: 25 }, { x: 200, y: 99 }, { x: 300, y: 25 }], pins: { from: false, to: false } },
    },
    {
      name: 'Delete takes a corner away',
      ed: straight, h: { kind: 'corner', i: 1 }, key: 'Delete',
      want: { controls: [{ x: 100, y: 25 }, { x: 300, y: 25 }], pins: { from: false, to: false } },
    },
    {
      name: 'Backspace too',
      ed: straight, h: { kind: 'corner', i: 1 }, key: 'Backspace',
      want: { controls: [{ x: 100, y: 25 }, { x: 300, y: 25 }], pins: { from: false, to: false } },
    },
    {
      name: 'Enter on a "+" adds a corner at its midpoint',
      ed: straight, h: { kind: 'insert', i: 0 }, key: 'Enter',
      want: { controls: [{ x: 100, y: 25 }, { x: 150, y: 62.5 }, { x: 200, y: 100 }, { x: 300, y: 25 }], pins: { from: false, to: false } },
    },
    {
      name: 'Space on a "+" too',
      ed: straight, h: { kind: 'insert', i: 1 }, key: ' ',
      want: { controls: [{ x: 100, y: 25 }, { x: 200, y: 100 }, { x: 250, y: 62.5 }, { x: 300, y: 25 }], pins: { from: false, to: false } },
    },
    { name: 'an arrow key on a "+" does nothing', ed: straight, h: { kind: 'insert', i: 0 }, key: 'ArrowLeft', want: null },
    {
      name: 'an end slides along its box, and is pinned',
      ed: straight, h: { kind: 'end', end: 'from' }, key: 'ArrowDown',
      want: { controls: [{ x: 100, y: 33 }, { x: 200, y: 100 }, { x: 300, y: 25 }], pins: { from: true, to: false } },
    },
    {
      name: 'a bent run moves square to itself, pinning both ends',
      ed: bent, h: { kind: 'segment', i: 1 }, key: 'ArrowRight',
      want: { controls: [{ x: 100, y: 25 }, { x: 208, y: 25 }, { x: 208, y: 40 }, { x: 300, y: 40 }], pins: { from: true, to: true } },
    },
    { name: 'along a run an arrow key does nothing', ed: bent, h: { kind: 'segment', i: 1 }, key: 'ArrowDown', want: null },
    { name: 'Delete on an end does nothing', ed: straight, h: { kind: 'end', end: 'to' }, key: 'Delete', want: null },
    { name: 'a letter does nothing', ed: straight, h: { kind: 'corner', i: 1 }, key: 'x', want: null },
    { name: 'a corner index that is an end does nothing', ed: straight, h: { kind: 'corner', i: 0 }, key: 'ArrowLeft', want: null },
  ];
  it.each(cases)('$name', ({ ed, h, key, shift, want }) => {
    expect(routeKey(ed, h, key, shift ?? false)).toEqual(want);
  });
});
