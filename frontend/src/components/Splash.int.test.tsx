// @vitest-environment jsdom
// How the splash goes away. The drawing is anime.js's and needs real layout, so
// it is faked: a fade here just finishes.
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const restarts = vi.hoisted(() => {
  const w = window as unknown as { go: unknown; runtime: unknown; matchMedia: unknown };
  w.go = { main: { App: {} } };
  w.runtime = {};
  w.matchMedia = () => ({ matches: false });
  return { n: 0 };
});

vi.mock('animejs', () => ({
  animate: (_: unknown, options: { onComplete?: () => void }) => options.onComplete?.(),
  createTimeline: () => ({ add: () => {}, pause: () => {}, restart: () => restarts.n++ }),
  stagger: () => 0,
  svg: { createDrawable: () => [] },
}));

import { setSplashDone, splashDone } from '../store';
import Splash from './Splash';

beforeEach(() => {
  vi.useFakeTimers();
  setSplashDone(false);
  restarts.n = 0;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const space = () => fireEvent.keyDown(window, { code: 'Space' });
const click = () => fireEvent.click(document.querySelector('.splash')!);
const wait = (ms: number) => vi.advanceTimersByTime(ms);

describe('leaving the splash', () => {
  it.each<{ name: string; act: () => void; gone: boolean }>([
    { name: 'stays for most of a minute', act: () => wait(59_999), gone: false },
    { name: 'goes by itself after a minute', act: () => wait(60_000), gone: true },
    { name: 'goes at once on a click', act: click, gone: true },
    {
      name: 'waits a whole minute again after a replay',
      act: () => {
        wait(50_000);
        space();
        wait(59_999);
      },
      gone: false,
    },
    {
      name: 'goes a minute after the last replay',
      act: () => {
        wait(50_000);
        space();
        wait(60_000);
      },
      gone: true,
    },
  ])('$name', ({ act, gone }) => {
    render(() => <Splash />);
    act();
    expect(splashDone()).toBe(gone);
  });

  it('replays on space', () => {
    render(() => <Splash />);
    space();
    expect(restarts.n).toBe(1);
  });

  it('leaves no timer behind once unmounted', () => {
    render(() => <Splash />);
    cleanup();
    wait(60_000);
    expect(splashDone()).toBe(false);
  });
});
