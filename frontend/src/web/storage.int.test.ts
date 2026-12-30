// The IndexedDB store against an in-memory IndexedDB.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { indexedDbStore, type KeyValueStore } from './storage';

describe('indexedDbStore', () => {
  it.each<{ name: string; act: (s: KeyValueStore) => Promise<unknown>; want: [string, unknown][] }>([
    { name: 'keeps what it is given', act: (s) => s.set('b', [1, 2]), want: [['a', 'one'], ['b', [1, 2]]] },
    { name: 'replaces by key', act: (s) => s.set('a', 'two'), want: [['a', 'two']] },
    { name: 'deletes', act: (s) => s.delete('a'), want: [] },
    { name: 'deleting a missing key changes nothing', act: (s) => s.delete('z'), want: [['a', 'one']] },
  ])('$name, and a later visit sees it', async ({ act, want }) => {
    const factory = new IDBFactory();
    const first = indexedDbStore('yv', factory);
    await first.set('a', 'one');
    await act(first);

    const later = indexedDbStore('yv', factory);
    const found = await Promise.all((await later.keys()).map(async (k) => [k, await later.get(k)]));
    expect(found).toEqual(want);
  });

  it('answers undefined for a key it never had', async () => {
    expect(await indexedDbStore('yv', new IDBFactory()).get('nothing')).toBeUndefined();
  });

  it('tries again after the browser refused to open it', async () => {
    const real = new IDBFactory();
    let refusals = 1;
    const flaky = {
      open: (...args: Parameters<IDBFactory['open']>) => {
        if (refusals-- > 0) throw new Error('blocked');
        return real.open(...args);
      },
    } as IDBFactory;
    const store = indexedDbStore('yv', flaky);
    await expect(store.get('a')).rejects.toThrow('blocked');
    await expect(store.get('a')).resolves.toBeUndefined();
  });

  it('rejects a value the browser cannot store, keeping the old one', async () => {
    const store = indexedDbStore('yv', new IDBFactory());
    await store.set('a', 'one');
    await expect(store.set('a', () => {})).rejects.toThrow();
    expect(await store.get('a')).toBe('one');
  });
});
