// The web host's storage: a few values by key. IndexedDB, because it is the one
// browser store with room for the database snapshot.

export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

const TABLE = 'values';

export function indexedDbStore(name: string, factory: IDBFactory = indexedDB): KeyValueStore {
  let opened: Promise<IDBDatabase> | undefined;
  const open = () =>
    (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => void req.result.createObjectStore(TABLE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((e: unknown) => {
      opened = undefined; // a refusal now is not a refusal for good
      throw e;
    }));

  // Settles when the transaction commits, not when the request succeeds: a full
  // disk fails at the commit.
  const run = async <T>(mode: IDBTransactionMode, op: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(TABLE, mode);
      const req = op(tx.objectStore(TABLE));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error ?? req.error);
    });
  };

  return {
    get: <T>(key: string) => run('readonly', (t) => t.get(key) as IDBRequest<T | undefined>),
    set: async (key, value) => void (await run('readwrite', (t) => t.put(value, key))),
    delete: async (key) => void (await run('readwrite', (t) => t.delete(key))),
    keys: async () => (await run('readonly', (t) => t.getAllKeys())).map(String),
  };
}
