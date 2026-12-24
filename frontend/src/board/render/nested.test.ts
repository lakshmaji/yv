import { describe, expect, it } from 'vitest';
import type { BoardElement, BoardLayout, BoardRelation } from '../../types';
import { DEFAULT_SIZE } from '../catalog/registry';
import { buildHierarchy } from '../model/hierarchy';
import { sampleBoard, type SampleId } from '../sample';
import type { Rect } from './geometry';
import { arrangeLevel, FRAME, layoutNested, levelEdges, packRows, type NestedBox } from './nested';

const el = (id: string, extra: Partial<BoardElement> = {}): BoardElement => ({ id, level: 'container', name: id, ...extra });
const nested = (els: BoardElement[]) => layoutNested(buildHierarchy(els));
const byId = (boxes: NestedBox[]) => new Map(boxes.map((b) => [b.id, b]));

const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('packRows', () => {
  const size = (w = 100, h = 50) => ({ w, h });
  const cases: {
    name: string;
    order: { id: string; x: number; y: number; h: number }[];
    sizes?: Record<string, { w: number; h: number }>;
    want: Record<string, { x: number; y: number }>;
  }[] = [
    { name: 'one box at the origin', order: [{ id: 'a', x: 500, y: 300, h: 50 }], want: { a: { x: 0, y: 0 } } },
    {
      name: 'a row keeps left-to-right order',
      order: [{ id: 'b', x: 400, y: 0, h: 50 }, { id: 'a', x: 0, y: 10, h: 50 }],
      want: { a: { x: 0, y: 0 }, b: { x: 140, y: 0 } },
    },
    {
      name: 'clearly lower starts a new row',
      order: [{ id: 'a', x: 0, y: 0, h: 50 }, { id: 'b', x: 0, y: 200, h: 50 }],
      want: { a: { x: 0, y: 0 }, b: { x: 0, y: 90 } },
    },
    {
      name: 'a row is as tall as its tallest box',
      order: [{ id: 'a', x: 0, y: 0, h: 50 }, { id: 'big', x: 300, y: 5, h: 50 }, { id: 'c', x: 0, y: 400, h: 50 }],
      sizes: { big: size(100, 300) },
      want: { a: { x: 0, y: 0 }, big: { x: 140, y: 0 }, c: { x: 0, y: 340 } },
    },
    {
      name: 'a wide grown frame pushes its neighbour along',
      order: [{ id: 'wide', x: 0, y: 0, h: 50 }, { id: 'b', x: 250, y: 0, h: 50 }],
      sizes: { wide: size(800, 50) },
      want: { wide: { x: 0, y: 0 }, b: { x: 840, y: 0 } },
    },
  ];
  it.each(cases)('$name', ({ order, sizes = {}, want }) => {
    const all = new Map(order.map((o) => [o.id, sizes[o.id] ?? size()]));
    expect(Object.fromEntries(packRows(order, all))).toEqual(want);
  });
});

describe('layoutNested', () => {
  it('an empty board is empty', () => expect(nested([])).toEqual([]));

  it('a leaf keeps its own size', () => {
    const [b] = nested([el('a', { x: 0, y: 0, w: 220, h: 100 })]);
    expect(b).toEqual({ id: 'a', rect: { x: 0, y: 0, w: 220, h: 100 }, depth: 0, group: false, offset: { x: 0, y: 0 }, content: { x: 20, y: 54 } });
  });

  it('a leaf with no size gets the default', () => {
    expect(nested([el('a')])[0].rect).toMatchObject({ w: DEFAULT_SIZE.w, h: DEFAULT_SIZE.h });
  });

  it('a group frames its child with padding and a name strip', () => {
    const m = byId(nested([el('g', { x: 0, y: 0 }), el('c', { parentId: 'g', x: 300, y: 300, w: 200, h: 96 })]));
    expect(m.get('g')).toMatchObject({ group: true, depth: 0 });
    expect(m.get('c')!.rect).toEqual({ x: FRAME.pad, y: FRAME.head + FRAME.pad, w: 200, h: 96 });
    expect(m.get('g')!.rect).toEqual({ x: 0, y: 0, w: 200 + 2 * FRAME.pad, h: 96 + 2 * FRAME.pad + FRAME.head });
  });

  it('a frame is never narrower than the element itself', () => {
    const m = byId(nested([el('g', { w: 600 }), el('c', { parentId: 'g', w: 100, h: 50 })]));
    expect(m.get('g')!.rect.w).toBe(600);
  });

  const depths: { name: string; els: BoardElement[]; want: Record<string, [number, boolean]> }[] = [
    { name: 'flat', els: [el('a'), el('b')], want: { a: [0, false], b: [0, false] } },
    {
      name: 'three deep',
      els: [el('sys'), el('ctr', { parentId: 'sys' }), el('cmp', { parentId: 'ctr' }), el('code', { parentId: 'cmp' })],
      want: { sys: [0, true], ctr: [1, true], cmp: [2, true], code: [3, false] },
    },
    { name: 'a dangling parent sits at the top', els: [el('orphan', { parentId: 'ghost' })], want: { orphan: [0, false] } },
  ];
  it.each(depths)('depth and grouping: $name', ({ els, want }) => {
    const got = Object.fromEntries(nested(els).map((b) => [b.id, [b.depth, b.group]]));
    expect(got).toEqual(want);
  });

  it('draws parents before their children', () => {
    const boxes = nested([el('c', { parentId: 'g' }), el('d', { parentId: 'c' }), el('g')]);
    expect(boxes.map((b) => b.id)).toEqual(['g', 'c', 'd']);
  });

  it('does not change the elements it was given', () => {
    const els = [el('g', { x: 5, y: 6 }), el('c', { parentId: 'g', x: 700, y: 800 })];
    const before = JSON.stringify(els);
    nested(els);
    expect(JSON.stringify(els)).toBe(before);
  });

  // The invariants, on the boards people actually open first, in every arrangement.
  const samples: { id: SampleId; layout: BoardLayout | undefined }[] = (['aws', 'chat'] as SampleId[]).flatMap((id) =>
    ([undefined, 'grid', 'layered-lr', 'layered-tb'] as const).map((layout) => ({ id, layout })));
  describe.each(samples)('the $id sample, $layout', ({ id, layout }) => {
    const board = { ...sampleBoard(id), layout };
    const h = buildHierarchy(board.elements);
    const boxes = layoutNested(h, board);
    const m = byId(boxes);

    it('shows every element exactly once', () => {
      expect(boxes.map((b) => b.id).sort()).toEqual(board.elements.map((e) => e.id).sort());
    });

    it('puts every child inside its parent, below the name strip', () => {
      for (const e of board.elements.filter((x) => x.parentId)) {
        const parent = m.get(e.parentId!)!.rect;
        const content = { x: parent.x, y: parent.y + FRAME.head, w: parent.w, h: parent.h - FRAME.head };
        expect(inside(m.get(e.id)!.rect, content), `${e.id} inside ${e.parentId}`).toBe(true);
      }
    });

    it('never overlaps siblings', () => {
      const siblings = new Map<string, NestedBox[]>();
      for (const e of board.elements) {
        const k = e.parentId ?? '';
        siblings.set(k, [...(siblings.get(k) ?? []), m.get(e.id)!]);
      }
      for (const list of siblings.values()) {
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            expect(overlap(list[i].rect, list[j].rect), `${list[i].id} / ${list[j].id}`).toBe(false);
          }
        }
      }
    });

    it('a child is one deeper than its parent', () => {
      for (const e of board.elements.filter((x) => x.parentId)) {
        expect(m.get(e.id)!.depth).toBe(m.get(e.parentId!)!.depth + 1);
      }
    });
  });
});

const rel = (from: string, to: string): BoardRelation => ({ id: `${from}-${to}`, from, to });

describe('levelEdges', () => {
  // sys holds api and db; api holds ctrl and repo.
  const els = [
    el('web'), el('sys'), el('idp'),
    el('api', { parentId: 'sys' }), el('db', { parentId: 'sys' }),
    el('ctrl', { parentId: 'api' }), el('repo', { parentId: 'api' }),
  ];
  const h = buildHierarchy(els);
  const rels = [rel('web', 'ctrl'), rel('ctrl', 'repo'), rel('repo', 'db'), rel('ctrl', 'idp'), rel('web', 'api')];
  const cases: { parent: string | null; want: string[] }[] = [
    { parent: null, want: ['web>sys', 'sys>idp'] },
    { parent: 'sys', want: ['api>db'] },
    { parent: 'api', want: ['ctrl>repo'] },
  ];
  it.each(cases)('inside $parent', ({ parent, want }) =>
    expect(levelEdges(h, rels, parent).map((e) => `${e.from}>${e.to}`)).toEqual(want));
});

describe('arrangement presets', () => {
  // Stored positions put the callee first in reading order; layering must not care.
  const els = [el('c', { x: 0, y: 0 }), el('b', { x: 300, y: 0 }), el('a', { x: 600, y: 0 })];
  const relations = [rel('a', 'b'), rel('b', 'c')];
  const h = buildHierarchy(els);
  const cases: { layout: BoardLayout | undefined; order: (m: Map<string, NestedBox>) => boolean }[] = [
    { layout: undefined, order: (m) => m.get('c')!.rect.x < m.get('b')!.rect.x && m.get('b')!.rect.x < m.get('a')!.rect.x },
    { layout: 'grid', order: (m) => m.get('c')!.rect.x < m.get('b')!.rect.x },
    { layout: 'layered-lr', order: (m) => m.get('a')!.rect.x < m.get('b')!.rect.x && m.get('b')!.rect.x < m.get('c')!.rect.x },
    { layout: 'layered-tb', order: (m) => m.get('a')!.rect.y < m.get('b')!.rect.y && m.get('b')!.rect.y < m.get('c')!.rect.y },
  ];
  it.each(cases)('$layout', ({ layout, order }) => expect(order(byId(layoutNested(h, { layout, relations })))).toBe(true));
});

describe('positions dragged in the bird\'s-eye view', () => {
  const cases: { name: string; els: BoardElement[]; layout?: BoardLayout; id: string; want: { x: number; y: number } }[] = [
    { name: 'top level, grid', els: [el('a', { birdsEye: { x: 500, y: 40 } }), el('b')], id: 'a', want: { x: 500, y: 40 } },
    { name: 'top level, layered', els: [el('a', { birdsEye: { x: 500, y: 40 } }), el('b')], layout: 'layered-lr', id: 'a', want: { x: 500, y: 40 } },
    {
      name: 'inside a frame, relative to its content',
      els: [el('g', { birdsEye: { x: 100, y: 100 } }), el('c', { parentId: 'g', birdsEye: { x: 30, y: 10 } })],
      id: 'c', want: { x: 100 + FRAME.pad + 30, y: 100 + FRAME.head + FRAME.pad + 10 },
    },
  ];
  it.each(cases)('$name', ({ els, layout, id, want }) => {
    const m = byId(layoutNested(buildHierarchy(els), { layout, relations: [] }));
    expect({ x: m.get(id)!.rect.x, y: m.get(id)!.rect.y }).toEqual(want);
  });

  it('offset is what a drag stores, at every depth', () => {
    const els = [el('g', { x: 0, y: 0 }), el('h', { x: 400, y: 0 }), el('c', { parentId: 'h', x: 0, y: 0 }), el('d', { parentId: 'h', x: 300, y: 0 })];
    const boxes = layoutNested(buildHierarchy(els));
    const m = byId(boxes);
    for (const b of boxes) {
      const parent = els.find((e) => e.id === b.id)!.parentId;
      const origin = parent ? { x: m.get(parent)!.rect.x + FRAME.pad, y: m.get(parent)!.rect.y + FRAME.head + FRAME.pad } : { x: 0, y: 0 };
      expect({ x: b.rect.x - origin.x, y: b.rect.y - origin.y }, b.id).toEqual(b.offset);
    }
  });

  // g sits at slot 100,100, so its content origin is 120,154; c is 100×50 and
  // b, a sibling at 0,0 in g's content, stays put while c goes past it.
  const upLeft: { name: string; c: { x: number; y: number }; g: Rect; cAt: { x: number; y: number } }[] = [
    { name: 'up: the frame top follows the child', c: { x: 0, y: -50 }, g: { x: 100, y: 50, w: 240, h: 220 }, cAt: { x: 120, y: 104 } },
    { name: 'left: the frame side follows the child', c: { x: -70, y: 0 }, g: { x: 30, y: 100, w: 310, h: 170 }, cAt: { x: 50, y: 154 } },
    { name: 'both at once', c: { x: -70, y: -50 }, g: { x: 30, y: 50, w: 310, h: 220 }, cAt: { x: 50, y: 104 } },
  ];
  it.each(upLeft)('a frame grows $name', ({ c, g, cAt }) => {
    const els = [
      el('g', { birdsEye: { x: 100, y: 100 } }),
      el('b', { parentId: 'g', w: 200, h: 96, birdsEye: { x: 0, y: 0 } }),
      el('c', { parentId: 'g', w: 100, h: 50, birdsEye: c }),
    ];
    const m = byId(nested(els));
    expect(m.get('g')!.rect).toEqual(g);
    expect(m.get('g')!.offset).toEqual({ x: 100, y: 100 });
    expect(m.get('g')!.content).toEqual({ x: 120, y: 154 });
    expect({ x: m.get('c')!.rect.x, y: m.get('c')!.rect.y }).toEqual(cAt);
    expect(m.get('b')!.rect).toEqual({ x: 120, y: 154, w: 200, h: 96 });
  });

  it('a grandchild above its frame grows every frame round it', () => {
    const els = [
      el('g', { birdsEye: { x: 0, y: 200 } }),
      el('f', { parentId: 'g', birdsEye: { x: 0, y: 0 } }),
      el('c', { parentId: 'f', w: 100, h: 50, birdsEye: { x: 0, y: -100 } }),
    ];
    const m = byId(nested(els));
    const c = m.get('c')!.rect;
    for (const id of ['f', 'g']) expect(inside(c, m.get(id)!.rect), id).toBe(true);
    // f's content starts at 20,254+54 = 20,308; c is 100 above it.
    expect(c.y).toBe(208);
  });

  // g holds b (200×96 at 0,0) and c (100×50 at 0,120); h follows it unpinned.
  // Growing up or left is drawn over the gap before g and leaves h where it
  // was; growing right or down still pushes it, as before.
  type Layout = 'grid' | 'layered-lr' | 'layered-tb';
  const follow: { name: string; layout: Layout; move: 'b' | 'c'; to: { x: number; y: number }; h: { x: number; y: number } }[] = [
    { name: 'grid: unmoved', layout: 'grid', move: 'c', to: { x: 0, y: 120 }, h: { x: 280, y: 0 } },
    { name: 'grid: left stays', layout: 'grid', move: 'c', to: { x: -70, y: 120 }, h: { x: 280, y: 0 } },
    { name: 'grid: up stays', layout: 'grid', move: 'b', to: { x: 0, y: -60 }, h: { x: 280, y: 0 } },
    { name: 'grid: right pushes', layout: 'grid', move: 'c', to: { x: 150, y: 120 }, h: { x: 330, y: 0 } },
    { name: 'layered-lr: unmoved', layout: 'layered-lr', move: 'c', to: { x: 0, y: 120 }, h: { x: 70, y: 284 } },
    { name: 'layered-lr: left stays', layout: 'layered-lr', move: 'c', to: { x: -70, y: 120 }, h: { x: 70, y: 284 } },
    { name: 'layered-lr: up stays', layout: 'layered-lr', move: 'b', to: { x: 0, y: -60 }, h: { x: 70, y: 284 } },
    { name: 'layered-lr: down pushes', layout: 'layered-lr', move: 'c', to: { x: 0, y: 200 }, h: { x: 70, y: 364 } },
    { name: 'layered-tb: unmoved', layout: 'layered-tb', move: 'c', to: { x: 0, y: 120 }, h: { x: 280, y: 97 } },
    { name: 'layered-tb: left stays', layout: 'layered-tb', move: 'c', to: { x: -70, y: 120 }, h: { x: 280, y: 97 } },
    { name: 'layered-tb: up stays', layout: 'layered-tb', move: 'b', to: { x: 0, y: -60 }, h: { x: 280, y: 97 } },
    { name: 'layered-tb: right pushes', layout: 'layered-tb', move: 'c', to: { x: 150, y: 120 }, h: { x: 330, y: 97 } },
  ];
  it.each(follow)('the box after a grown frame: $name', ({ layout, move, to, h }) => {
    const at = { b: { x: 0, y: 0 }, c: { x: 0, y: 120 }, [move]: to };
    const els = [
      el('g', { x: 0, y: 0 }), el('h', { x: 400, y: 0, w: 100, h: 50 }),
      el('b', { parentId: 'g', w: 200, h: 96, birdsEye: at.b }), el('c', { parentId: 'g', w: 100, h: 50, birdsEye: at.c }),
    ];
    const r = byId(layoutNested(buildHierarchy(els), { layout, relations: [] })).get('h')!.rect;
    expect({ x: r.x, y: r.y }).toEqual(h);
  });

  // Nothing else holds g's right edge, so moving its only child left pulls
  // that edge in from 240 to g's own 200 and h closes up: presets keep no
  // memory of earlier places.
  it('the box after a frame closes up when a drag pulls the frame in', () => {
    const els = (c: { x: number; y: number }) => [
      el('g', { x: 0, y: 0, w: 200 }), el('h', { x: 400, y: 0, w: 100, h: 50 }),
      el('c', { parentId: 'g', w: 200, h: 96, birdsEye: c }),
    ];
    const hx = (c: { x: number; y: number }) => byId(nested(els(c))).get('h')!.rect.x;
    expect([hx({ x: 0, y: 0 }), hx({ x: -70, y: 0 })]).toEqual([280, 240]);
  });

  it("a frame as wide as its own name keeps its right edge when a child goes left", () => {
    const els = [el('g', { x: 0, y: 0, w: 600 }), el('c', { parentId: 'g', w: 100, h: 50, birdsEye: { x: -70, y: 0 } })];
    expect(byId(nested(els)).get('g')!.rect).toEqual({ x: -70, y: 0, w: 670, h: 124 });
  });

  it('a frame grows to hold a child dragged outward', () => {
    const els = [el('g'), el('c', { parentId: 'g', w: 100, h: 50, birdsEye: { x: 400, y: 300 } })];
    const g = byId(layoutNested(buildHierarchy(els))).get('g')!.rect;
    expect(g.w).toBeGreaterThanOrEqual(400 + 100 + 2 * FRAME.pad);
    expect(g.h).toBe(300 + 50 + 2 * FRAME.pad + FRAME.head);
  });
});

describe('arrangeLevel', () => {
  // The callee sits first in reading order, and the level starts at 500,300.
  const els = [
    el('c', { x: 500, y: 300, w: 100, h: 50 }), el('b', { x: 800, y: 300, w: 100, h: 50 }), el('a', { x: 1100, y: 300, w: 100, h: 50 }),
    el('inner', { parentId: 'a', x: 0, y: 0 }),
  ];
  const relations = [rel('a', 'b'), rel('b', 'c'), rel('inner', 'c')];
  const h = buildHierarchy(els);
  const cases: { layout: BoardLayout | undefined; want: Record<string, { x: number; y: number }> }[] = [
    { layout: undefined, want: { c: { x: 500, y: 300 }, b: { x: 660, y: 300 }, a: { x: 820, y: 300 } } },
    { layout: 'layered-lr', want: { a: { x: 500, y: 300 }, b: { x: 720, y: 300 }, c: { x: 940, y: 300 } } },
    { layout: 'layered-tb', want: { a: { x: 500, y: 300 }, b: { x: 500, y: 470 }, c: { x: 500, y: 640 } } },
  ];
  it.each(cases)('$layout', ({ layout, want }) =>
    expect(Object.fromEntries(arrangeLevel(h, { layout, relations }, null))).toEqual(want));

  it('arranges only the level asked for', () => {
    expect([...arrangeLevel(h, { relations }, 'a').keys()]).toEqual(['inner']);
  });
  it('an empty level arranges nothing', () => expect(arrangeLevel(h, { relations }, 'c').size).toBe(0));
});
