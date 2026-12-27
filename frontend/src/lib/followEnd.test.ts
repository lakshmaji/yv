import { describe, expect, it } from 'vitest';
import { createFollow } from './followEnd';

type Step =
  | { grow: number } // content height after new lines
  | { scroll: number } // the user scrolls to this position
  | { resize: number; top: number } // the box changes height, moving the view
  | { restart: true };

const cases: { name: string; steps: Step[]; top: number }[] = [
  { name: 'follows new content', steps: [{ grow: 200 }, { grow: 400 }], top: 300 },
  { name: 'stays where the user scrolled to', steps: [{ grow: 400 }, { scroll: 40 }, { grow: 600 }], top: 40 },
  { name: 'stays when scrolled up by a single line', steps: [{ grow: 400 }, { scroll: 281 }, { grow: 600 }], top: 281 },
  { name: 'counts a rounded pixel short as the end', steps: [{ grow: 400 }, { scroll: 298.6 }, { grow: 600 }], top: 500 },
  { name: 'follows again once scrolled back down', steps: [{ grow: 400 }, { scroll: 40 }, { scroll: 300 }, { grow: 600 }], top: 500 },
  { name: 'keeps following through a resize that moves the view', steps: [{ grow: 400 }, { resize: 250, top: 140 }, { grow: 600 }], top: 350 },
  { name: 'stays put through a resize when scrolled up', steps: [{ grow: 400 }, { scroll: 40 }, { resize: 250, top: 40 }, { grow: 600 }], top: 40 },
  { name: 'follows content that starts over', steps: [{ grow: 400 }, { scroll: 40 }, { restart: true }, { grow: 600 }], top: 500 },
];

describe('createFollow', () => {
  it.each(cases)('$name', ({ steps, top }) => {
    let position = 0;
    const box = {
      scrollHeight: 0,
      clientHeight: 100,
      get scrollTop() { return position; },
      set scrollTop(v: number) { position = Math.min(v, Math.max(0, this.scrollHeight - this.clientHeight)); },
    };
    const follow = createFollow(() => box);
    for (const step of steps) {
      if ('grow' in step) {
        box.scrollHeight = step.grow;
        follow.grew();
      } else if ('scroll' in step) {
        box.scrollTop = step.scroll;
        follow.scrolled();
      } else if ('resize' in step) {
        // A browser reports the move before it reports the new size.
        box.clientHeight = step.resize;
        position = step.top;
        follow.scrolled();
        follow.resized();
      } else {
        follow.restart();
      }
    }
    expect(box.scrollTop).toBe(top);
  });
});
