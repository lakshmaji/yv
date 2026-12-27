// A textarea as tall as its text. jsdom lays nothing out, so the box's width
// and its text's height are set here, and the observer is run by hand.
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fitHeight } from './fitHeight';

let resize = () => {};
let watching = false;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() { watching = true; }
    disconnect() { watching = false; }
  });
});
afterEach(() => vi.unstubAllGlobals());

const frame = () => new Promise((r) => requestAnimationFrame(r));

describe('fitHeight', () => {
  it('refits when the width changes, which rewraps the lines', async () => {
    const el = document.createElement('textarea');
    const box = { width: 400, text: 40 };
    Object.defineProperty(el, 'clientWidth', { get: () => box.width });
    Object.defineProperty(el, 'scrollHeight', { get: () => box.text });
    const dispose = createRoot((d) => { fitHeight(el, () => ''); return d; });
    resize();
    await frame();
    expect(el.style.height).toBe('40px');

    const steps: { name: string; width: number; text: number; height: string }[] = [
      { name: 'the same width is left alone', width: 400, text: 60, height: '40px' },
      { name: 'a narrower one refits', width: 300, text: 60, height: '60px' },
      { name: 'a hidden box measures nothing', width: 0, text: 0, height: '60px' },
      { name: 'shown again, it refits', width: 300, text: 80, height: '80px' },
    ];
    for (const s of steps) {
      Object.assign(box, { width: s.width, text: s.text });
      resize();
      await frame();
      expect(el.style.height, s.name).toBe(s.height);
    }

    dispose();
    expect(watching).toBe(false);
  });
});
