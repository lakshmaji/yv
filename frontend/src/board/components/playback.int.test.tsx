// @vitest-environment jsdom
// The replay's frame loop against the real timeline, with the animation frames
// driven by hand.
import { createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialTimeline, timelineReducer, type TimelineAction } from '../replay/timeline';
import { createPlayback } from './playback';

const waiting = new Map<number, FrameRequestCallback>();
let asked = 0;
let now = 0;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (waiting.set(++asked, cb), asked));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => waiting.delete(id));
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});
afterEach(() => {
  waiting.clear();
  now = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A replay of ten frames, playing, at one beat every 700 ms. */
function playing() {
  const [active, setActive] = createSignal(true);
  const [timeline, setTimeline] = createSignal(initialTimeline(10));
  const replay = (a: TimelineAction) => void setTimeline((t) => timelineReducer(t, a));
  const dispose = createRoot((dispose) => {
    createPlayback({ timeline, replay }, active, () => false);
    return dispose;
  });
  replay({ type: 'play' });
  return { timeline, replay, setActive, dispose };
}

/** Runs the screen for `ms`, and returns the most loops waiting at any frame. */
function run(ms: number): number {
  let most = 0;
  for (const end = now + ms; now < end;) {
    now += 100;
    most = Math.max(most, waiting.size);
    const due = [...waiting.values()];
    waiting.clear();
    due.forEach((cb) => cb(now));
  }
  return most;
}

describe('a playing replay', () => {
  it('runs one frame loop, however many beats have passed', () => {
    const p = playing();
    expect(run(3500)).toBe(1);
    expect(p.timeline().cursor).toBe(5);
    p.dispose();
  });

  it.each([
    { name: 'paused', stop: { type: 'pause' } as const },
    { name: 'stepped by hand', stop: { type: 'stepForward' } as const },
    { name: 'at its end', stop: null },
  ])('asks for no more frames once $name', ({ stop }) => {
    const p = playing();
    run(1500);
    if (stop) p.replay(stop);
    else run(10_000);
    run(100);
    expect(waiting.size).toBe(0);
    p.dispose();
  });

  it('holds its place while the board is hidden, and goes on when it shows', () => {
    const p = playing();
    run(1500);
    p.setActive(false);
    run(100);
    expect(waiting.size).toBe(0);
    run(5000);
    expect(p.timeline().cursor).toBe(2);
    p.setActive(true);
    expect(run(1500)).toBe(1);
    expect(p.timeline().cursor).toBe(4);
    p.dispose();
  });

  it('asks for no more frames once the board is gone', () => {
    const p = playing();
    run(1500);
    p.dispose();
    run(100);
    expect(waiting.size).toBe(0);
  });
});
