import { describe, expect, it } from 'vitest';
import { chooseRenderMode, supportsHtmlInCanvas, type RenderMode } from './detect';

/** A document whose canvas reflects `content` only when supported. */
function fakeDoc(supported: boolean): Document {
  return {
    createElement: () => {
      const el: Record<string, unknown> = {};
      el.setAttribute = (k: string, v: string) => { if (supported && k === 'content') el.content = v; };
      return el;
    },
  } as unknown as Document;
}

describe('render mode', () => {
  const cases: { name: string; supported: boolean; override?: RenderMode | null; want: RenderMode }[] = [
    { name: 'Chromium with HTML-in-Canvas', supported: true, want: 'html-in-canvas' },
    { name: 'WebKit without it', supported: false, want: 'dom-overlay' },
    { name: 'forced overlay', supported: true, override: 'dom-overlay', want: 'dom-overlay' },
    { name: 'cannot force an unsupported API', supported: false, override: 'html-in-canvas', want: 'dom-overlay' },
  ];
  it.each(cases)('$name', ({ supported, override, want }) => {
    expect(supportsHtmlInCanvas(fakeDoc(supported))).toBe(supported);
    expect(chooseRenderMode(fakeDoc(supported), override)).toBe(want);
  });

  it('no document means no support', () => expect(supportsHtmlInCanvas(undefined)).toBe(false));
});
