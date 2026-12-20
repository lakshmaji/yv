// @vitest-environment jsdom
// The rendered string must be a document a browser accepts: an SVG that
// fails to parse draws nothing in <img>, silently.
import { describe, expect, it } from 'vitest';
import type { DesignDoc } from './doc';
import { designSvg } from './svg';

const cases: { name: string; d: DesignDoc }[] = [
  { name: 'empty', d: { v: 1, items: [] } },
  { name: 'strokes, text and a background', d: { v: 1, background: '#123', items: [
    { kind: 'stroke', id: 'a', points: [0, 0, 5, 5, 9, 1], color: '#fff', width: 3 },
    { kind: 'text', id: 'b', x: 4, y: 40, text: 'A & B <C> "d"', size: 20, color: '#000', bold: true },
  ] } },
  { name: 'unicode text', d: { v: 1, items: [{ kind: 'text', id: 't', x: 0, y: 20, text: 'Ünïcødé ✨ 日本', size: 12, color: '#000' }] } },
];

describe('designSvg parses as SVG', () => {
  it.each(cases)('$name', ({ d }) => {
    const parsed = new DOMParser().parseFromString(designSvg(d), 'image/svg+xml');
    expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(parsed.documentElement.nodeName).toBe('svg');
    expect(parsed.getElementsByTagName('script')).toHaveLength(0);
  });
});
