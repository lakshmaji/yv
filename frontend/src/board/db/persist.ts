// Writes the database snapshot to Go after changes settle. Debounced, because
// a drag is dozens of edits; serialised, because two overlapping dumps could
// land out of order and leave the older one on disk.
export interface PersisterDeps {
  /** Produces the snapshot (base64 gzip'd tar). */
  dump: () => Promise<string>;
  /** Stores it; resolves "ok" or "error: …" like every Go save method. */
  save: (b64: string) => Promise<string>;
  delayMs?: number;
  onError?: (message: string) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

export interface Persister {
  /** Note that something changed; a save follows once changes settle. */
  schedule(): void;
  /** Saves now if anything is pending, and waits for it. */
  flush(): Promise<void>;
  /** True while a change has not reached disk yet. */
  pending(): boolean;
}

export function createPersister(d: PersisterDeps): Persister {
  const delay = d.delayMs ?? 1500;
  const setTimer = d.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = d.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let timer: unknown = null;
  let dirty = false;
  let running: Promise<void> | null = null;

  /** One dump-and-save. False when it failed; the change stays dirty. */
  const saveOnce = async (): Promise<boolean> => {
    dirty = false;
    let error: string | null = null;
    try {
      const res = await d.save(await d.dump());
      if (res !== 'ok') error = res.replace(/^error:\s*/, '');
    } catch (e) {
      error = (e as Error).message;
    }
    if (error === null) return true;
    dirty = true;
    d.onError?.(error);
    return false;
  };

  const run = (): Promise<void> => {
    if (running) return running;
    running = (async () => {
      // A change made during a save gets its own save once this one is done.
      // A failure is not retried in a loop: the next change or flush retries.
      while (dirty && (await saveOnce()));
      running = null;
    })();
    return running;
  };

  return {
    schedule() {
      dirty = true;
      if (timer !== null) clearTimer(timer);
      timer = setTimer(() => {
        timer = null;
        void run();
      }, delay);
    },
    async flush() {
      if (timer !== null) {
        clearTimer(timer);
        timer = null;
      }
      if (running) await running;
      if (dirty) await run();
    },
    pending: () => dirty || running !== null || timer !== null,
  };
}

/**
 * Wraps save for a session that could not open the snapshot on disk (a newer
 * schema, or a data directory PGlite refused) and started empty. Before its
 * first save, setAside has Go move that file beside itself, so the session can
 * never replace boards it never read; a newer build can still be pointed at
 * the kept file. If moving it fails, nothing is saved: the throw reaches the
 * persister, which reports it and retries on the next change.
 */
export function setAsideFirst(
  setAside: () => Promise<string>,
  save: (b64: string) => Promise<string>,
  onSetAside: (notice: string) => void,
): (b64: string) => Promise<string> {
  let done = false;
  return async (b64) => {
    if (!done) {
      const notice = await setAside();
      done = true;
      if (notice) onSetAside(notice);
    }
    return save(b64);
  };
}
