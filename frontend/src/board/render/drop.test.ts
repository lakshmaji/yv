import { describe, expect, it } from 'vitest';
import { dropAt, type Drop } from './drop';
import type { SceneNode } from './scene';

const frame = (id: string, x: number, y: number, w: number, h: number) =>
  ({ id, rect: { x, y, w, h }, frame: { depth: 0 } }) as SceneNode;
const leaf = (id: string, x: number, y: number) => ({ id, rect: { x, y, w: 200, h: 96 } }) as SceneNode;

// Parents first, as the scene draws them.
const nodes = [frame('outer', 0, 0, 600, 400), frame('inner', 100, 100, 300, 200), leaf('leaf', 450, 50)];

describe('dropAt', () => {
  const cases: { name: string; birdseye: boolean; p: { x: number; y: number }; want: Drop }[] = [
    { name: 'levels: the point on the open level', birdseye: false, p: { x: 150, y: 150 }, want: { kind: 'level', at: { x: 150, y: 150 } } },
    { name: "bird's-eye: off every frame is the top level", birdseye: true, p: { x: 900, y: 900 }, want: { kind: 'birdseye', parentId: null, at: { x: 900, y: 900 } } },
    { name: "bird's-eye: the innermost frame, inside its content", birdseye: true, p: { x: 150, y: 170 }, want: { kind: 'birdseye', parentId: 'inner', at: { x: 30, y: 16 } } },
    { name: "bird's-eye: a leaf is not a frame", birdseye: true, p: { x: 460, y: 60 }, want: { kind: 'birdseye', parentId: 'outer', at: { x: 440, y: 6 } } },
  ];
  it.each(cases)('$name', ({ birdseye, p, want }) => expect(dropAt(birdseye, { nodes }, p)).toEqual(want));
});
