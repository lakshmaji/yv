// Auto arrange against real ELK: what it answers is not written down here
// (that is ELK's business), only what an arrangement must be.
import { describe, expect, it } from 'vitest';
import type { Board } from '../types';
import { buildHierarchy } from './model/hierarchy';
import { autoArrangeOps } from './autoArrange';
import { applyEdit } from './model/edits';
import { layoutNested } from './render/nested';
import { layoutLevel } from './render/layout';
import { overlaps } from './render/geometry';

// A chain declared backwards and placed on one spot, so nothing about the
// input already reads in order.
const board: Board = {
  id: 'b', name: 'B', version: 1,
  elements: [
    { id: 'db', level: 'context', name: 'DB', x: 50, y: 70 },
    { id: 'api', level: 'context', name: 'API', x: 50, y: 70 },
    { id: 'web', level: 'context', name: 'Web', x: 50, y: 70 },
    { id: 'shop', level: 'context', name: 'Shop', x: 50, y: 70 },
    { id: 'a', parentId: 'shop', level: 'container', name: 'A', x: 0, y: 0 },
    { id: 'b', parentId: 'shop', level: 'container', name: 'B', x: 0, y: 0 },
  ],
  relations: [
    { id: 'r1', from: 'api', to: 'db' },
    { id: 'r2', from: 'web', to: 'api' },
    { id: 'r3', from: 'a', to: 'b' },
    { id: 'r4', from: 'web', to: 'a' },
  ],
};
const h = buildHierarchy(board.elements);
const apply = (ops: Awaited<ReturnType<typeof autoArrangeOps>>) => ops.reduce((b, op) => applyEdit(b, op), board);

describe('autoArrangeOps with ELK', () => {
  const layouts: { layout: Board['layout']; axis: 'x' | 'y' }[] = [{ layout: 'layered-lr', axis: 'x' }, { layout: 'layered-tb', axis: 'y' }];
  it.each(layouts)('levels ($layout): callers before callees, nothing overlapping, starting where the level did', async ({ layout, axis }) => {
    const b = { ...board, layout };
    const ops = await autoArrangeOps(b, h, 'levels', null, new Set());
    expect(ops.every((o) => o.type === 'moveElement')).toBe(true);
    const after = apply(ops);
    const rects = layoutLevel(after.elements.filter((e) => !e.parentId));
    const at = (id: string) => rects.get(id)![axis];
    expect(at('web')).toBeLessThan(at('api'));
    expect(at('api')).toBeLessThan(at('db'));
    const all = [...rects.values()];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i], all[j])).toBe(false);
    expect(Math.min(...all.map((r) => r.x))).toBe(50);
    expect(Math.min(...all.map((r) => r.y))).toBe(70);
  });

  it('levels: arranges inside a box expanded in place, and leaves the rest alone', async () => {
    const closed = await autoArrangeOps(board, h, 'levels', null, new Set());
    expect(closed.map((o) => ('id' in o ? o.id : '')).sort()).toEqual(['api', 'db', 'shop', 'web']);
    const open = await autoArrangeOps(board, h, 'levels', null, new Set(['shop']));
    expect(open.map((o) => ('id' in o ? o.id : '')).sort()).toEqual(['a', 'api', 'b', 'db', 'shop', 'web']);
  });

  it("bird's-eye: sets every box's place in its frame, and leaves x/y alone", async () => {
    const ops = await autoArrangeOps({ ...board, layout: 'layered-lr' }, h, 'birdseye', null, new Set());
    expect(ops.every((o) => o.type === 'setBirdsEye')).toBe(true);
    const after = apply(ops);
    expect(after.elements.map((e) => [e.x, e.y])).toEqual(board.elements.map((e) => [e.x, e.y]));
    const boxes = layoutNested(buildHierarchy(after.elements), after);
    const rect = (id: string) => boxes.find((x) => x.id === id)!.rect;
    // A frame holds its children, and siblings do not overlap.
    const shop = rect('shop');
    for (const id of ['a', 'b']) {
      const r = rect(id);
      expect(r.x >= shop.x && r.y >= shop.y && r.x + r.w <= shop.x + shop.w && r.y + r.h <= shop.y + shop.h).toBe(true);
    }
    const top = ['db', 'api', 'web', 'shop'].map(rect);
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) expect(overlaps(top[i], top[j])).toBe(false);
    expect(rect('web').x).toBeLessThan(rect('api').x);
  });

  it('is the same every time', async () => {
    const a = await autoArrangeOps(board, h, 'birdseye', null, new Set());
    const b = await autoArrangeOps(board, h, 'birdseye', null, new Set());
    expect(b).toEqual(a);
  });
});
