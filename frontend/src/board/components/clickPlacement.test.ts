import { describe, expect, it } from 'vitest';
import { clickSpot } from './clickPlacement';

const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height }) as DOMRect;

/** A canvas at (100, 50) with these panels, in client coordinates, over it. */
const canvas = (panels: DOMRect[]) =>
  ({
    getBoundingClientRect: () => rect(100, 50, 800, 600),
    querySelectorAll: () => panels.map((r) => ({ getBoundingClientRect: () => r })),
  }) as unknown as HTMLElement;

describe('clickSpot', () => {
  const still = { tx: 0, ty: 0, k: 1 };
  // The middle of an 800×600 view puts a 200×96 card at 300, 252.
  const cases: { name: string; panels: DOMRect[]; boxes: { x: number; y: number; w: number; h: number }[]; at: { x: number; y: number }; tx: number; ty: number }[] = [
    { name: 'the middle of the view', panels: [], boxes: [], at: { x: 300, y: 252 }, tx: 0, ty: 0 },
    { name: 'clear of a panel over the middle', panels: [rect(400, 302, 200, 96)], boxes: [], at: { x: 300, y: 372 }, tx: 0, ty: 0 },
    { name: 'a panel not shown is no panel', panels: [rect(0, 0, 0, 0)], boxes: [], at: { x: 300, y: 252 }, tx: 0, ty: 0 },
    // Boxes over everything in view: below it, panned just far enough.
    { name: 'panned to when the view is full', panels: [], boxes: [{ x: 0, y: 0, w: 800, h: 600 }], at: { x: 300, y: 612 }, tx: 0, ty: -132 },
  ];
  it.each(cases)('$name', ({ panels, boxes, at, tx, ty }) => {
    expect(clickSpot(canvas(panels), still, { w: 800, h: 600 }, boxes, null)).toEqual({ at, camera: { tx, ty, k: 1 } });
  });
});
