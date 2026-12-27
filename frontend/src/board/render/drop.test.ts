import { describe, expect, it } from 'vitest';
import { buildHierarchy } from '../model/hierarchy';
import type { BoardElement } from '../../types';
import { copySpot, dropAt, type Drop, openSpot } from './drop';
import { layoutOpen } from './expand';
import type { SceneNode } from './scene';

const frame = (id: string, x: number, y: number, w: number, h: number) =>
  ({ id, rect: { x, y, w, h }, frame: { depth: 0 } }) as SceneNode;
const leaf = (id: string, x: number, y: number) => ({ id, rect: { x, y, w: 200, h: 96 } }) as SceneNode;

// Parents first, as the scene draws them.
const nodes = [
  frame('outer', 0, 0, 600, 400), frame('inner', 100, 100, 300, 200), leaf('leaf', 450, 50),
  // A child reaches 200 above and left of its content origin at 800,552.
  { ...frame('grown', 600, 498, 400, 300), content: { x: 800, y: 552 } },
];

// Levels view: shop (0,0) holds api (0,0); shop expanded.
const levels = layoutOpen(buildHierarchy([
  { id: 'shop', level: 'context', name: 'Shop', x: 0, y: 0 },
  { id: 'api', parentId: 'shop', level: 'container', name: 'API', x: 0, y: 0 },
]), null, new Set(['shop']));

describe('openSpot', () => {
  const want = { x: 0, y: 0 };
  const card = (x: number, y: number) => ({ x, y, w: 200, h: 96 });
  const view = { x: -400, y: -300, w: 1000, h: 700 };
  const cases: { name: string; taken: { x: number; y: number; w: number; h: number }[]; within?: typeof view; want: { x: number; y: number } }[] = [
    { name: 'the middle when clear', taken: [], want: { x: 0, y: 0 } },
    { name: 'below when the middle is covered', taken: [card(10, 10)], want: { x: 0, y: 144 } },
    { name: 'then above', taken: [card(0, 0), card(0, 144)], want: { x: 0, y: -144 } },
    { name: 'then to the right', taken: [card(0, 0), card(0, 144), card(0, -144)], want: { x: 248, y: 0 } },
    { name: 'clear of a frame, not just of its corner', taken: [{ x: -300, y: -200, w: 560, h: 300 }], want: { x: 0, y: 144 } },
    { name: 'a spot in view over a nearer one out of it', taken: [card(0, 0)], within: { x: -40, y: -20, w: 700, h: 140 }, want: { x: 248, y: 0 } },
    { name: 'the nearest when nothing in view is clear', taken: [card(0, 0)], within: { x: 0, y: 0, w: 200, h: 96 }, want: { x: 0, y: 144 } },
  ];
  it.each(cases)('$name', ({ taken, within = view, want: spot }) => {
    expect(openSpot(want, taken, within)).toEqual(spot);
  });
});

describe('copySpot', () => {
  const box = (id: string, extra: Partial<BoardElement> = {}): BoardElement => ({ id, level: 'context', name: id, ...extra });
  const cases: { name: string; level: BoardElement[]; want: { x: number; y: number } }[] = [
    { name: 'below the original', level: [box('a', { x: 100, y: 100 })], want: { x: 100, y: 244 } },
    { name: 'clear of what is already there', level: [box('a', { x: 0, y: 0 }), box('b', { x: 0, y: 144 })], want: { x: 0, y: -144 } },
    { name: 'a larger box by its own size', level: [box('a', { x: 0, y: 0, w: 400, h: 300 })], want: { x: 0, y: 348 } },
    { name: 'beside where an unplaced box is drawn', level: [box('a')], want: { x: 0, y: 144 } },
  ];
  it.each(cases)('$name', ({ level, want }) => {
    expect(copySpot(level, 'a')).toEqual(want);
  });
});

describe('dropAt', () => {
  // The new card is 200×96: `at` is its top-left, centred on the pointer.
  // The expanded shop pushes x from 200 by 40 and y from 96 by 74.
  const cases: { name: string; birdseye: boolean; p: { x: number; y: number }; want: Drop }[] = [
    { name: 'levels: past the expanded box, the push undone', birdseye: false, p: { x: 400, y: 300 }, want: { kind: 'level', parentId: null, at: { x: 260, y: 178 } } },
    { name: 'levels: inside an expanded box, on its level', birdseye: false, p: { x: 50, y: 70 }, want: { kind: 'level', parentId: 'shop', at: { x: -70, y: -32 } } },
    { name: 'levels: the pointer past the push, the top-left before it', birdseye: false, p: { x: 250, y: 300 }, want: { kind: 'level', parentId: null, at: { x: 150, y: 178 } } },
    { name: 'levels: top-left early in the gap snaps to its near side', birdseye: false, p: { x: 310, y: 300 }, want: { kind: 'level', parentId: null, at: { x: 199, y: 178 } } },
    { name: 'levels: top-left late in the gap snaps to its far side', birdseye: false, p: { x: 335, y: 300 }, want: { kind: 'level', parentId: null, at: { x: 200, y: 178 } } },
    { name: "bird's-eye: off every frame is the top level", birdseye: true, p: { x: 900, y: 900 }, want: { kind: 'birdseye', parentId: null, at: { x: 800, y: 852 } } },
    { name: "bird's-eye: the innermost frame, inside its content", birdseye: true, p: { x: 150, y: 170 }, want: { kind: 'birdseye', parentId: 'inner', at: { x: -70, y: -32 } } },
    { name: "bird's-eye: a frame grown up and left measures from its content, not its corner", birdseye: true, p: { x: 900, y: 600 }, want: { kind: 'birdseye', parentId: 'grown', at: { x: 0, y: 0 } } },
    { name: "bird's-eye: a leaf is not a frame", birdseye: true, p: { x: 460, y: 60 }, want: { kind: 'birdseye', parentId: 'outer', at: { x: 340, y: -42 } } },
  ];
  it.each(cases)('$name', ({ birdseye, p, want }) => expect(dropAt(birdseye ? null : levels, { nodes }, p)).toEqual(want));
});
