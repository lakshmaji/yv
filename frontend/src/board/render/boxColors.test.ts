import { describe, expect, it } from 'vitest';
import type { Board, BoardElement } from '../../types';
import { boxColors, boxStyle, inkOn, longHex, luminance } from './boxColors';

const el = (x: Partial<BoardElement> = {}): BoardElement => ({ id: 'a', level: 'container', name: 'A', ...x });

describe('boxColors', () => {
  const board: Pick<Board, 'levelColors'> = { levelColors: { container: { fill: '#ffec99', stroke: '#1971c2' }, component: { fill: '#abc' } } };
  const cases: { name: string; el: BoardElement; board: Pick<Board, 'levelColors'>; want: object }[] = [
    { name: 'nothing set: the theme', el: el(), board: {}, want: {} },
    { name: 'the level default', el: el(), board, want: { fill: '#ffec99', stroke: '#1971c2' } },
    { name: 'its own fill wins, the level stroke stays', el: el({ fill: '#ffc9c9' }), board, want: { fill: '#ffc9c9', stroke: '#1971c2' } },
    { name: 'another level\'s default does not apply', el: el({ level: 'code' }), board, want: {} },
    { name: 'a component takes the component default', el: el({ level: 'component' }), board, want: { fill: '#abc' } },
    { name: 'a bad own colour falls back to the level', el: el({ fill: 'red;x:y' }), board, want: { fill: '#ffec99', stroke: '#1971c2' } },
    { name: 'a bad level colour is dropped', el: el(), board: { levelColors: { container: { fill: 'url(x)' } } }, want: {} },
  ];
  it.each(cases)('$name', ({ el: e, board: b, want }) => expect(boxColors(e, b)).toEqual(want));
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
  ];
  it.each(cases)('$name', ({ c, group, want }) => expect(boxStyle(c, group)).toEqual(want));
});
