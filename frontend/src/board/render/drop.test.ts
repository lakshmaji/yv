import { describe, expect, it } from 'vitest';
import { buildHierarchy } from '../model/hierarchy';
import { dropAt, type Drop } from './drop';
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
