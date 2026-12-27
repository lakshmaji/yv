// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { flushBeforeQuit, saveBeforeQuit } from './quitFlush';

const forget: (() => void)[] = [];
afterEach(() => {
  forget.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

describe('saving before quitting', () => {
  it('waits for every save, a failing one included', async () => {
    const done: string[] = [];
    forget.push(
      saveBeforeQuit(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        done.push('slow');
      }),
      saveBeforeQuit(() => Promise.reject(new Error('disk full'))),
    );
    await flushBeforeQuit();
    expect(done).toEqual(['slow']);
  });

  it('commits the field being typed in first', async () => {
    const input = document.body.appendChild(document.createElement('input'));
    let committed = '';
    input.addEventListener('change', () => (committed = input.value));
    let saved = '';
    forget.push(saveBeforeQuit(async () => void (saved = committed)));
    input.focus();
    input.value = 'Checkout';
    // jsdom fires no change on blur by itself; browsers do.
    input.addEventListener('blur', () => input.dispatchEvent(new Event('change')));
    await flushBeforeQuit();
    expect(saved).toBe('Checkout');
  });
});
