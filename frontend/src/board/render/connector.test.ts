import { describe, expect, it } from 'vitest';
import {
  dragSegment, insertCorner, isHorizontal, midpoints, moveCorner, moveEnd, nearestSpan, removeCorner, routeOf, snapToBox,
} from './connector';
import type { BoardPort } from '../../types';
import type { Point, Rect } from './geometry';
import { midpointOf, throughOrthogonal } from './route';

const a: Rect = { x: 0, y: 0, w: 100, h: 60 };
const b: Rect = { x: 400, y: 200, w: 100, h: 60 };
const axisAligned = (ps: Point[]) => ps.every((p, i) => i === 0 || p.x === ps[i - 1].x || p.y === ps[i - 1].y);

// Right side of a at its middle, across, down, across into b's left side.
const path: Point[] = [{ x: 100, y: 30 }, { x: 250, y: 30 }, { x: 250, y: 230 }, { x: 400, y: 230 }];

describe('dragSegment', () => {
  const cases: { name: string; controls: Point[]; i: number; d: Point; want: Point[] }[] = [
    {
      name: 'an inner run moves square to itself only',
      controls: path, i: 1, d: { x: 40, y: 999 },
      want: [{ x: 100, y: 30 }, { x: 290, y: 30 }, { x: 290, y: 230 }, { x: 400, y: 230 }],
    },
    {
      name: 'the first run leaves a stub on its box and goes where it is dragged',
      controls: path, i: 0, d: { x: -5, y: 120 },
      want: [{ x: 100, y: 30 }, { x: 116, y: 30 }, { x: 116, y: 150 }, { x: 250, y: 150 }, { x: 250, y: 230 }, { x: 400, y: 230 }],
    },
    {
      name: 'the last run does the same at the other box',
      controls: path, i: 2, d: { x: 0, y: -100 },
      want: [{ x: 100, y: 30 }, { x: 250, y: 30 }, { x: 250, y: 130 }, { x: 384, y: 130 }, { x: 384, y: 230 }, { x: 400, y: 230 }],
    },
    {
      name: 'a short end run keeps half of itself as the stub',
      controls: [{ x: 100, y: 30 }, { x: 110, y: 30 }, { x: 110, y: 230 }, { x: 400, y: 230 }], i: 0, d: { x: 0, y: 50 },
      want: [{ x: 100, y: 30 }, { x: 105, y: 30 }, { x: 105, y: 80 }, { x: 110, y: 80 }, { x: 110, y: 230 }, { x: 400, y: 230 }],
    },
    {
      name: 'an end run along its side, not square to it, moves only its inner corner',
      controls: [{ x: 100, y: 30 }, { x: 100, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 230 }], i: 0, d: { x: 30, y: 0 },
      want: [{ x: 100, y: 30 }, { x: 130, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 230 }],
    },
    {
      name: 'a single run grows a detour',
      controls: [{ x: 100, y: 30 }, { x: 400, y: 30 }], i: 0, d: { x: 0, y: -50 },
      want: [{ x: 100, y: 30 }, { x: 175, y: 30 }, { x: 175, y: -20 }, { x: 325, y: -20 }, { x: 325, y: 30 }, { x: 400, y: 30 }],
    },
    { name: 'a run that is not there changes nothing', controls: path, i: 3, d: { x: 10, y: 10 }, want: path },
  ];
  it.each(cases.filter((c) => !c.name.startsWith('an end run along')))('$name: stays square', ({ controls, i, d }) => {
    expect(axisAligned(dragSegment(controls, i, d, a, b))).toBe(true);
  });
  it.each(cases)('$name', ({ controls, i, d, want }) => {
    const before = structuredClone(controls);
    const out = dragSegment(controls, i, d, a, b);
    expect(out).toEqual(want);
    // The ends never move, and the path handed in is left as it was.
    expect(out[0]).toEqual(before[0]);
    expect(out[out.length - 1]).toEqual(before[before.length - 1]);
    expect(controls).toEqual(before);
  });
});

describe('corners', () => {
  const line: Point[] = [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 0 }];
  const cases: { name: string; run: () => Point[]; want: Point[] }[] = [
    { name: 'move a corner', run: () => moveCorner(line, 1, { x: 60, y: 70 }), want: [line[0], { x: 60, y: 70 }, line[2]] },
    { name: 'an end is not a corner to move', run: () => moveCorner(line, 0, { x: 9, y: 9 }), want: line },
    { name: 'insert after the first span', run: () => insertCorner(line, 0, { x: 20, y: 30 }), want: [line[0], { x: 20, y: 30 }, line[1], line[2]] },
    { name: 'insert on the last span', run: () => insertCorner(line, 1, { x: 80, y: 30 }), want: [line[0], line[1], { x: 80, y: 30 }, line[2]] },
    { name: 'insert past the end lands on the last span', run: () => insertCorner(line, 9, { x: 80, y: 30 }), want: [line[0], line[1], { x: 80, y: 30 }, line[2]] },
    { name: 'remove a corner', run: () => removeCorner(line, 1), want: [line[0], line[2]] },
    { name: 'an end cannot be removed', run: () => removeCorner(line, 2), want: line },
  ];
  it.each(cases)('$name', ({ run, want }) => expect(run()).toEqual(want));

  it('midpoints sit half way along each span', () => {
    expect(midpoints(line)).toEqual([{ x: 25, y: 25 }, { x: 75, y: 25 }]);
  });
});

describe('ends', () => {
  const cases: { name: string; p: Point; want: Point }[] = [
    { name: 'dropped above, lands on the top', p: { x: 30, y: -50 }, want: { x: 30, y: 0 } },
    { name: 'dropped inside near the left', p: { x: 4, y: 40 }, want: { x: 0, y: 40 } },
    { name: 'dropped below and past the end, clamped to the side', p: { x: 80, y: 300 }, want: { x: 80, y: 60 } },
  ];
  it.each(cases)('$name', ({ p, want }) => {
    expect(snapToBox(a, p)).toEqual(want);
    expect(moveEnd(path, 'from', a, p)[0]).toEqual(want);
    expect(moveEnd(path, 'from', a, p).slice(1)).toEqual(path.slice(1));
  });
  it('the far end moves the last point', () => {
    expect(moveEnd(path, 'to', b, { x: 450, y: 500 })).toEqual([...path.slice(0, -1), { x: 450, y: 260 }]);
  });
});

describe('nearestSpan and isHorizontal', () => {
  const cases: { p: Point; span: number; horizontal: boolean }[] = [
    { p: { x: 180, y: 35 }, span: 0, horizontal: true },
    { p: { x: 245, y: 120 }, span: 1, horizontal: false },
    { p: { x: 380, y: 240 }, span: 2, horizontal: true },
  ];
  it.each(cases)('$p.x,$p.y is on span $span', ({ p, span, horizontal }) => {
    expect(nearestSpan(path, p)).toBe(span);
    expect(isHorizontal(path, span)).toBe(horizontal);
  });
});

describe('routeOf', () => {
  const m = midpointOf(a, b);
  const cases: { name: string; pins: { from: boolean; to: boolean }; want: object }[] = [
    { name: 'free ends keep only the corners', pins: { from: false, to: false }, want: { via: [{ x: 250 - m.x, y: 30 - m.y }, { x: 250 - m.x, y: 230 - m.y }] } },
    { name: 'a pinned start is a side and a fraction', pins: { from: true, to: false }, want: { from: { side: 'right', at: 0.5 } } },
    { name: 'both pinned', pins: { from: true, to: true }, want: { from: { side: 'right', at: 0.5 }, to: { side: 'left', at: 0.5 } } },
  ];
  it.each(cases)('$name', ({ pins, want }) => expect(routeOf(path, a, b, pins)).toMatchObject(want));

  // A box's corner lies on two sides; an end the user did not move keeps the one it was pinned to.
  const kept: { name: string; controls: Point[]; ports: { from?: BoardPort; to?: BoardPort }; want: object }[] = [
    {
      name: 'an untouched pin on the top at a corner stays on the top',
      controls: [{ x: 0, y: 0 }, { x: 250, y: 130 }, { x: 400, y: 200 }],
      ports: { from: { side: 'top', at: 0 }, to: { side: 'top', at: 0 } },
      want: { from: { side: 'top', at: 0 }, to: { side: 'top', at: 0 } },
    },
    {
      name: 'an end that moved takes the side it was moved to',
      controls: [{ x: 0, y: 30 }, { x: 250, y: 130 }, { x: 400, y: 200 }],
      ports: { from: { side: 'top', at: 0 }, to: { side: 'top', at: 0 } },
      want: { from: { side: 'left', at: 0.5 }, to: { side: 'top', at: 0 } },
    },
  ];
  it.each(kept)('$name', ({ controls, ports, want }) => {
    expect(routeOf(controls, a, b, { from: true, to: true }, ports)).toMatchObject(want);
  });

  it('two ends and nothing between keep no corners', () => {
    expect(routeOf([path[0], path[3]], a, b, { from: true, to: true })).not.toHaveProperty('via');
  });

  it('a dragged path drawn back from its route is the same path', () => {
    const dragged = dragSegment(path, 1, { x: -60, y: 0 }, a, b);
    const r = routeOf(dragged, a, b, { from: true, to: true });
    const via = r.via!.map((p) => ({ x: m.x + p.x, y: m.y + p.y }));
    expect(throughOrthogonal(dragged[0], 'right', via, dragged[dragged.length - 1], 'left')).toEqual(dragged);
  });
});
