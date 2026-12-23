import { describe, expect, it } from 'vitest';
import type { BoardElement } from '../../types';
import { buildHierarchy, type FocusId } from '../model/hierarchy';
import { contentOrigin, layoutOpen, levelPoint } from './expand';
import type { Rect } from './geometry';

// Every box 200×96 (the default size).
//
//   web (0,0)   shop (300,0)            idp (600,0)
//               ├─ api (0,0)   ├─ ctrl (0,0)
//               │              └─ repo (0,150)
//               └─ db (300,0)
//               note (300,200)
const at = (id: string, x: number, y: number, parentId?: string): BoardElement =>
  ({ id, parentId, level: parentId ? 'container' : 'context', name: id, x, y }) as BoardElement;
const h = buildHierarchy([
  at('web', 0, 0), at('shop', 300, 0), at('idp', 600, 0), at('note', 300, 200),
  at('api', 0, 0, 'shop'), at('db', 300, 0, 'shop'),
  at('ctrl', 0, 0, 'api'), at('repo', 0, 150, 'api'),
]);
const r = (x: number, y: number, w = 200, hh = 96): Rect => ({ x, y, w, h: hh });

describe('layoutOpen', () => {
  const cases: { name: string; focus: FocusId; open: string[]; want: Record<string, Rect> }[] = [
    {
      name: 'nothing open: every box where it is stored',
      focus: null, open: [],
      want: { web: r(0, 0), shop: r(300, 0), idp: r(600, 0), note: r(300, 200) },
    },
    {
      name: 'an open box frames its children and pushes right and below, not left',
      focus: null, open: ['shop'],
      want: {
        web: r(0, 0), shop: r(300, 0, 540, 170), idp: r(940, 0), note: r(300, 274),
        api: r(320, 54), db: r(620, 54),
      },
    },
    {
      name: 'nested: an open box inside an open box',
      focus: null, open: ['shop', 'api'],
      want: {
        web: r(0, 0), shop: r(300, 0, 580, 394), idp: r(980, 0), note: r(300, 498),
        api: r(320, 54, 240, 320), db: r(660, 54), ctrl: r(340, 108), repo: r(340, 258),
      },
    },
    {
      name: 'open but not on screen changes nothing',
      focus: null, open: ['api'],
      want: { web: r(0, 0), shop: r(300, 0), idp: r(600, 0), note: r(300, 200) },
    },
    {
      name: 'an open leaf changes nothing',
      focus: null, open: ['web'],
      want: { web: r(0, 0), shop: r(300, 0), idp: r(600, 0), note: r(300, 200) },
    },
    {
      name: 'inside a level',
      focus: 'shop', open: ['api'],
      want: { api: r(0, 0, 240, 320), db: r(340, 0), ctrl: r(20, 54), repo: r(20, 204) },
    },
  ];
  it.each(cases)('$name', ({ focus, open, want }) => {
    const got = layoutOpen(h, focus, new Set(open)).boxes;
    expect(Object.fromEntries(got.map((b) => [b.id, b.rect]))).toEqual(want);
  });

  it('keeps every box’s stored x/y as its offset', () => {
    const got = layoutOpen(h, null, new Set(['shop'])).boxes;
    expect(Object.fromEntries(got.map((b) => [b.id, b.offset]))).toEqual({
      web: { x: 0, y: 0 }, shop: { x: 300, y: 0 }, idp: { x: 600, y: 0 }, note: { x: 300, y: 200 },
      api: { x: 0, y: 0 }, db: { x: 300, y: 0 },
    });
  });

  it('marks open boxes as frames by depth, parents before children', () => {
    const got = layoutOpen(h, null, new Set(['shop', 'api'])).boxes;
    expect(got.filter((b) => b.frame).map((b) => [b.id, b.frame?.depth])).toEqual([['shop', 0], ['api', 1]]);
    const ids = got.map((b) => b.id);
    expect(ids.indexOf('shop')).toBeLessThan(ids.indexOf('api'));
    expect(ids.indexOf('api')).toBeLessThan(ids.indexOf('ctrl'));
  });
});

describe('levelPoint', () => {
  const cases: { name: string; open: string[]; p: { x: number; y: number }; want: { parentId: FocusId; at: { x: number; y: number } } }[] = [
    { name: 'off every frame, left of the push', open: ['shop'], p: { x: 50, y: 300 }, want: { parentId: null, at: { x: 50, y: 226 } } },
    { name: 'in the pushed region', open: ['shop'], p: { x: 950, y: 10 }, want: { parentId: null, at: { x: 610, y: 10 } } },
    { name: 'inside an open frame', open: ['shop'], p: { x: 680, y: 64 }, want: { parentId: 'shop', at: { x: 360, y: 10 } } },
    { name: 'pushed inside an open frame', open: ['shop', 'api'], p: { x: 700, y: 64 }, want: { parentId: 'shop', at: { x: 340, y: 10 } } },
    { name: 'the deepest frame', open: ['shop', 'api'], p: { x: 345, y: 270 }, want: { parentId: 'api', at: { x: 5, y: 162 } } },
    // shop's push opens x 500–840 and y 96–170, where nothing stored is drawn.
    { name: 'early in a gap: its near side', open: ['shop'], p: { x: 600, y: 252 }, want: { parentId: null, at: { x: 499, y: 178 } } },
    { name: 'late in a gap: its far side', open: ['shop'], p: { x: 800, y: 252 }, want: { parentId: null, at: { x: 500, y: 178 } } },
    { name: 'in both gaps', open: ['shop'], p: { x: 900, y: 160 }, want: { parentId: null, at: { x: 560, y: 96 } } },
  ];
  it.each(cases)('$name', ({ open, p, want }) => expect(levelPoint(layoutOpen(h, null, new Set(open)), p)).toEqual(want));
});

describe('layoutOpen: a frame keeps the origin it was opened with', () => {
  // shop (300,0) holds its children as stored below; opened with them at (0,0).
  const inShop = (kids: BoardElement[]) => buildHierarchy([at('shop', 300, 0), ...kids]);
  const pinned = new Map([['shop', { x: 0, y: 0 }]]);
  const cases: { name: string; kids: BoardElement[]; origins?: Map<string, { x: number; y: number }>; want: Record<string, Rect> }[] = [
    {
      name: 'an only child dragged by (50,20) moves by (50,20)',
      kids: [at('api', 50, 20, 'shop')], origins: pinned,
      want: { shop: r(300, 0, 290, 190), api: r(370, 74) },
    },
    {
      name: 'the leftmost child dragged right moves; its sibling stays',
      kids: [at('api', 50, 0, 'shop'), at('db', 300, 0, 'shop')], origins: pinned,
      want: { shop: r(300, 0, 540, 170), api: r(370, 54), db: r(620, 54) },
    },
    {
      name: 'the topmost child dragged down moves; its sibling stays',
      kids: [at('api', 0, 20, 'shop'), at('db', 300, 40, 'shop')], origins: pinned,
      want: { shop: r(300, 0, 540, 210), api: r(320, 74), db: r(620, 94) },
    },
    {
      name: 'dragged past the pinned corner, the frame grows round it',
      kids: [at('api', -30, 0, 'shop')], origins: pinned,
      want: { shop: r(300, 0, 240, 170), api: r(320, 54) },
    },
    {
      name: 'no pin: the content starts at its top-left',
      kids: [at('api', 50, 20, 'shop')],
      want: { shop: r(300, 0, 240, 170), api: r(320, 54) },
    },
  ];
  it.each(cases)('$name', ({ kids, origins, want }) => {
    const got = layoutOpen(inShop(kids), null, new Set(['shop']), origins).boxes;
    expect(Object.fromEntries(got.map((b) => [b.id, b.rect]))).toEqual(want);
  });
});

describe('contentOrigin', () => {
  const cases: { name: string; id: string; want: { x: number; y: number } | null }[] = [
    { name: 'the top-left of its children', id: 'shop', want: { x: 0, y: 0 } },
    { name: 'across children apart on both axes', id: 'api', want: { x: 0, y: 0 } },
    { name: 'a leaf has none', id: 'ctrl', want: null },
  ];
  it.each(cases)('$name', ({ id, want }) => expect(contentOrigin(h, id)).toEqual(want));
});
