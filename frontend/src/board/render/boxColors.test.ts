import { describe, expect, it } from 'vitest';
import type { BoardElement } from '../../types';
import { COMPONENT_KINDS, type ComponentKind } from '../catalog/types';
import { HEX_COLOR } from '../model/edits';
// @ts-expect-error: the frontend has no Node types; vitest runs on Node, and
// a ?raw import of a .css file comes back empty under vitest.
import { readFileSync } from 'node:fs';
import { boxColors, boxStyle, contrast, fillsByKind, inkOn, KIND_COLORS, longHex, luminance } from './boxColors';

const el = (x: Partial<BoardElement> = {}): BoardElement => ({ id: 'a', level: 'container', name: 'A', ...x });

describe('boxColors', () => {
  const cases: { name: string; el: BoardElement; kind?: ComponentKind; group?: boolean; fill?: boolean; want: object }[] = [
    { name: 'nothing set: the theme', el: el(), kind: 'cache', want: {} },
    { name: 'board fills components: its component\'s colour', el: el(), kind: 'cache', fill: true, want: { fill: '#f0883e' } },
    { name: 'its own fill wins over the board fill', el: el({ fill: '#ffc9c9' }), kind: 'cache', fill: true, want: { fill: '#ffc9c9' } },
    { name: 'a transparent fill wins over the board fill', el: el({ fill: 'transparent' }), kind: 'cache', fill: true, want: { fill: 'transparent' } },
    { name: 'a stroke is never transparent', el: el({ stroke: 'transparent' }), kind: 'cache', want: {} },
    { name: 'a box holding boxes is never filled', el: el(), kind: 'cluster', group: true, fill: true, want: {} },
    { name: 'a box with children keeps its own colours', el: el({ fill: '#abc', stroke: '#def' }), group: true, want: { fill: '#abc', stroke: '#def' } },
    { name: 'no catalog entry: the theme', el: el(), fill: true, want: {} },
    { name: 'its own stroke beside the kind fill', el: el({ stroke: '#e03131' }), kind: 'db', fill: true, want: { fill: '#db61a2', stroke: '#e03131' } },
    { name: 'a bad own fill falls back to the kind', el: el({ fill: 'red;x:y' }), kind: 'queue', fill: true, want: { fill: '#d29922' } },
    { name: 'a bad own stroke is dropped', el: el({ stroke: 'url(x)' }), kind: 'queue', want: {} },
  ];
  it.each(cases)('$name', ({ el: e, kind, group, fill, want }) => expect(boxColors(e, kind, !!group, !!fill)).toEqual(want));
});

describe('kind colours', () => {
  // board.css paints each [data-kind] badge; a filled box must be the same colour.
  const css = readFileSync(new URL('../board.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/((?:\[data-kind='[a-z]+'\],?\s*)+)\{\s*--kind:\s*(#[0-9a-f]+);\s*\}/g)];
  const inCss = new Map(rules.flatMap(([, sel, color]) => [...sel.matchAll(/'([a-z]+)'/g)].map(([, k]) => [k, color])));
  it.each(COMPONENT_KINDS.map((k) => [k]))('%s matches board.css', (k) => {
    expect(HEX_COLOR.test(KIND_COLORS[k])).toBe(true);
    expect(inCss.get(k)).toBe(KIND_COLORS[k]);
  });
});

describe('fillsByKind', () => {
  const cases: { name: string; board: Parameters<typeof fillsByKind>[0]; want: boolean }[] = [
    { name: 'no board', board: null, want: false },
    { name: 'cards, never chosen', board: {}, want: false },
    { name: 'cards switched on', board: { fillComponents: true }, want: true },
    { name: 'icons, never chosen', board: { nodeStyle: 'icon' }, want: true },
    { name: 'icons switched on', board: { fillComponents: true, nodeStyle: 'icon' }, want: true },
    { name: 'icons switched off', board: { fillComponents: false, nodeStyle: 'icon' }, want: false },
  ];
  it.each(cases)('$name → $want', ({ board, want }) => expect(fillsByKind(board)).toBe(want));
});

describe('ink on a fill', () => {
  const cases: { fill: string; ink: string }[] = [
    { fill: '#ffffff', ink: '#0d1117' },
    { fill: '#ffec99', ink: '#0d1117' },
    { fill: '#a5d8ff', ink: '#0d1117' },
    { fill: '#000', ink: '#e6edf3' },
    { fill: '#1c2a3a', ink: '#e6edf3' },
    { fill: '#9c36b5', ink: '#e6edf3' },
  ];
  it.each(cases)('$fill → $ink', ({ fill, ink }) => expect(inkOn(fill).ink).toBe(ink));
  // The muted grey paints 11px text, so it must reach 4.5:1 on the fill or give way to the ink.
  const muted: { name: string; fill: string; muted: string }[] = [
    { name: 'a pastel keeps the dark grey', fill: '#ffec99', muted: '#424a53' },
    { name: 'a dark fill keeps the light grey', fill: '#1c2a3a', muted: '#9198a1' },
    { name: 'the DNS kind colour is too mid for grey', fill: '#a371f7', muted: '#0d1117' },
    { name: 'the database kind colour is too mid for grey', fill: '#db61a2', muted: '#0d1117' },
    { name: 'the cluster kind colour is too mid for grey', fill: '#39c5cf', muted: '#0d1117' },
    { name: 'black keeps the light grey', fill: '#000000', muted: '#9198a1' },
  ];
  it.each(muted)('$name', ({ fill, muted: want }) => expect(inkOn(fill).muted).toBe(want));
  const ratios: { a: string; b: string; want: number }[] = [
    { a: '#000', b: '#fff', want: 21 },
    { a: '#fff', b: '#000', want: 21 },
    { a: '#abc', b: '#abc', want: 1 },
  ];
  it.each(ratios)('contrast($a, $b) = $want', ({ a, b, want }) => expect(contrast(a, b)).toBeCloseTo(want));
  it('luminance runs black to white', () => {
    expect(luminance('#000')).toBe(0);
    expect(luminance('#fff')).toBeCloseTo(1);
  });
  it.each([['#AbC', '#aabbcc'], ['#A0B1C2', '#a0b1c2']])('longHex(%s) = %s', (a, b) => expect(longHex(a)).toBe(b));
});

describe('boxStyle', () => {
  const cases: { name: string; c: object; group: boolean; want: Record<string, string> }[] = [
    { name: 'no colours, no style', c: {}, group: false, want: {} },
    { name: 'a card fill brings its ink', c: { fill: '#ffec99' }, group: false, want: { '--node-fill': '#ffec99', '--node-ink': '#0d1117', '--node-muted': '#424a53' } },
    { name: 'a card stroke', c: { stroke: '#e03131' }, group: false, want: { '--node-stroke': '#e03131' } },
    { name: 'a frame: stroke is its border, fill a wash', c: { fill: '#abc', stroke: '#e03131' }, group: true, want: { '--frame': '#e03131', '--group-bg': '#aabbcc2e' } },
    { name: 'never anything but a colour', c: { fill: '#fff;background:url(x)', stroke: 'expression(1)' }, group: false, want: {} },
    { name: 'a transparent card keeps the theme\'s text', c: { fill: 'transparent' }, group: false, want: { '--node-fill': 'transparent' } },
    { name: 'a transparent frame has no wash', c: { fill: 'transparent' }, group: true, want: { '--group-bg': 'transparent' } },
  ];
  it.each(cases)('$name', ({ c, group, want }) => expect(boxStyle(c, group)).toEqual(want));
});
