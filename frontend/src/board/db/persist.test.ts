import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPersister, setAsideFirst } from './persist';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(results: string[] = []) {
  let n = 0;
  const saved: string[] = [];
  const errors: string[] = [];
  const p = createPersister({
    dump: async () => `snap-${++n}`,
    save: async (b64) => {
      saved.push(b64);
      return results.shift() ?? 'ok';
    },
    delayMs: 100,
    onError: (m) => errors.push(m),
  });
  return { p, saved, errors };
}

describe('createPersister', () => {
  const cases: { name: string; schedules: number[]; flushAt?: number; endAt: number; saves: number }[] = [
    { name: 'nothing scheduled, nothing saved', schedules: [], endAt: 1000, saves: 0 },
    { name: 'one change, one save after the delay', schedules: [0], endAt: 1000, saves: 1 },
    { name: 'a burst coalesces into one save', schedules: [0, 20, 40, 60, 80], endAt: 1000, saves: 1 },
    { name: 'changes far apart save separately', schedules: [0, 500], endAt: 1000, saves: 2 },
    { name: 'not saved before the delay', schedules: [0], endAt: 50, saves: 0 },
  ];
  it.each(cases)('$name', async ({ schedules, endAt, saves }) => {
    const { p, saved } = setup();
    let now = 0;
    for (const at of schedules) {
      await vi.advanceTimersByTimeAsync(at - now);
      now = at;
      p.schedule();
    }
    await vi.advanceTimersByTimeAsync(endAt - now);
    expect(saved).toHaveLength(saves);
  });

  it('flush saves immediately', async () => {
    const { p, saved } = setup();
    p.schedule();
    expect(p.pending()).toBe(true);
    await p.flush();
    expect(saved).toHaveLength(1);
    expect(p.pending()).toBe(false);
  });

  it('flush with nothing pending does nothing', async () => {
    const { p, saved } = setup();
    await p.flush();
    expect(saved).toHaveLength(0);
  });

  it('a change during a save gets its own save after it', async () => {
    let release!: () => void;
    const saved: string[] = [];
    let n = 0;
    const p = createPersister({
      dump: async () => `snap-${++n}`,
      save: (b64) => new Promise((res) => {
        saved.push(b64);
        if (saved.length === 1) release = () => res('ok');
        else res('ok');
      }),
      delayMs: 10,
    });
    p.schedule();
    await vi.advanceTimersByTimeAsync(10);
    expect(saved).toEqual(['snap-1']);
    p.schedule();
    await vi.advanceTimersByTimeAsync(10);
    release();
    await vi.advanceTimersByTimeAsync(10);
    expect(saved).toEqual(['snap-1', 'snap-2']);
  });

  const failures = [
    { name: 'Go refuses', result: 'error: disk full', message: 'disk full' },
    { name: 'unexpected reply', result: 'nope', message: 'nope' },
  ];
  it.each(failures)('reports a failed save: $name', async ({ result, message }) => {
    const { p, errors } = setup([result]);
    p.schedule();
    await vi.advanceTimersByTimeAsync(100);
    expect(errors).toEqual([message]);
    // Still dirty, so the next change or flush retries rather than losing it.
    expect(p.pending()).toBe(true);
    await p.flush();
    expect(p.pending()).toBe(false);
  });

  it('reports a thrown error', async () => {
    const p = createPersister({ dump: async () => { throw new Error('dump failed'); }, save: async () => 'ok', delayMs: 1, onError: (m) => errs.push(m) });
    const errs: string[] = [];
    p.schedule();
    await vi.advanceTimersByTimeAsync(1);
    expect(errs).toEqual(['dump failed']);
  });
});

describe('setAsideFirst', () => {
  const cases: { name: string; notice: string; failSetAside: boolean; saves: number; calls: string[]; notices: string[] }[] = [
    { name: 'moves aside once, before the first save', notice: 'kept as x', failSetAside: false, saves: 2, calls: ['setAside', 'save 1', 'save 2'], notices: ['kept as x'] },
    { name: 'nothing to move aside: no notice', notice: '', failSetAside: false, saves: 2, calls: ['setAside', 'save 1', 'save 2'], notices: [] },
    { name: 'a failed move saves nothing and is tried again', notice: 'kept as x', failSetAside: true, saves: 2, calls: ['setAside', 'setAside'], notices: [] },
  ];
  it.each(cases)('$name', async ({ notice, failSetAside, saves, calls: want, notices: wantNotices }) => {
    const calls: string[] = [];
    const notices: string[] = [];
    const save = setAsideFirst(
      async () => {
        calls.push('setAside');
        if (failSetAside) throw new Error('denied');
        return notice;
      },
      async (b64) => {
        calls.push(`save ${b64}`);
        return 'ok';
      },
      (m) => notices.push(m),
    );
    for (let i = 1; i <= saves; i++) await save(String(i)).catch(() => {});
    expect(calls).toEqual(want);
    expect(notices).toEqual(wantNotices);
  });
});
