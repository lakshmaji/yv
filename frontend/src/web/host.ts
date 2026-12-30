// The web's adapter for the board's port (board/ports.ts): the database and the
// user's components in the browser's storage, files through its pickers, and
// the desktop's own rules as WebAssembly. Nothing leaves the browser.
import type { BoardHost } from '../board/ports';
import type { CustomComponent } from '../types';
import type { ComponentChange, Rules } from './rules';
import { runsCode } from './runsCode';
import type { KeyValueStore } from './storage';

export interface WebHostDeps {
  store: KeyValueStore;
  rules: Rules;
  pickFile: (accept: string) => Promise<File | null>;
  /** Resolves the saved file's name, "" when cancelled. */
  saveFile: (name: string, text: string) => Promise<string>;
  /** Asks before a board that carries code is imported. */
  confirm: (message: string) => boolean;
  /** Asks the browser not to evict the site's data; once, after a first save. */
  persist?: () => unknown;
  /** A ready-made empty database for a first visit, "" if it cannot be had:
   *  restoring one is far quicker than creating one in the browser. */
  emptyDatabase?: () => Promise<string>;
  now?: () => number;
}

export const SNAPSHOT_KEY = 'snapshot';
const COMPONENTS_KEY = 'components';
const ICON_PREFIX = 'icon:';

export const CODE_WARNING =
  'This board contains code that runs in your browser when you simulate it, and it can read what this site has saved. Import it only if you trust where it came from.';

const reason = (e: unknown) => (e as Error).message;

export function createWebHost(d: WebHostDeps): BoardHost {
  const { store, rules } = d;
  const now = d.now ?? Date.now;
  let askedToPersist = false;

  // Component changes read, then write, so they run one at a time.
  let last: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const next = last.then(job, job);
    last = next;
    return next;
  };

  const components = async () => (await store.get<CustomComponent[]>(COMPONENTS_KEY)) ?? [];
  const storedIcons = async () =>
    (await store.keys()).filter((k) => k.startsWith(ICON_PREFIX)).map((k) => k.slice(ICON_PREFIX.length));

  /** Stores what the rules answered; "" or the reasons, like the desktop. */
  const apply = async (change: ComponentChange): Promise<string> => {
    if (change.errors?.length || !change.list) return (change.errors ?? ['nothing was changed']).join('\n');
    await store.set(COMPONENTS_KEY, change.list);
    if (change.released) await store.delete(ICON_PREFIX + change.released);
    return '';
  };

  // Icons picked in an editor that was then cancelled. Only now, before any
  // editor can be open. Best effort.
  void serial(async () => {
    const used = new Set((await components()).map((c) => c.icon));
    for (const name of await storedIcons()) {
      if (!used.has(name)) await store.delete(ICON_PREFIX + name);
    }
  }).catch(() => {});

  return {
    // A read that fails throws, so the board does not open: starting empty
    // would let the next save replace boards that were never read.
    LoadBoardSnapshot: async () => ({
      data: (await store.get<string>(SNAPSHOT_KEY)) ?? (await d.emptyDatabase?.().catch(() => '')) ?? '',
    }),

    async SaveBoardSnapshot(b64) {
      try {
        await store.set(SNAPSHOT_KEY, b64);
      } catch (e) {
        return `error: ${reason(e)}`;
      }
      if (!askedToPersist) {
        askedToPersist = true;
        d.persist?.();
      }
      return 'ok';
    },

    async SetAsideBoardSnapshot(why) {
      const data = await store.get<string>(SNAPSHOT_KEY);
      if (data === undefined) return '';
      const aside = `${SNAPSHOT_KEY}.corrupt-${Math.floor(now() / 1000)}`;
      await store.set(aside, data);
      await store.delete(SNAPSHOT_KEY);
      return `the board database could not be opened (${why}); it was kept in this browser as ${aside} before saving the new one`;
    },

    async ImportBoard() {
      // First, before anything is awaited: the click is what allows it.
      const file = await d.pickFile('.yaml,.yml');
      if (!file) return {};
      const { maxFileBytes } = await rules.limits();
      if (file.size > maxFileBytes) {
        return { path: file.name, errors: [`file is ${file.size} bytes, limit ${maxFileBytes}`] };
      }
      const res = await rules.parse(new Uint8Array(await file.arrayBuffer()));
      if (res.board && runsCode(res.board) && !d.confirm(CODE_WARNING)) return {};
      return { ...res, path: file.name };
    },

    async ExportBoard(board) {
      const { yaml, fileName, error } = await rules.marshal(board);
      if (!yaml || !fileName) throw new Error(error ?? 'the board could not be written');
      return d.saveFile(fileName, yaml);
    },

    // The list is stored sorted, so showing it needs no rules downloaded.
    ListBoardComponents: async () =>
      Promise.all(
        (await components()).map(async (c) =>
          c.icon ? { ...c, iconUrl: await store.get<string>(ICON_PREFIX + c.icon) } : c,
        ),
      ),

    SaveBoardComponent: (c) =>
      serial(async () => apply(await rules.saveComponent(await components(), c, await storedIcons()))).catch(reason),

    DeleteBoardComponent: (id) =>
      serial(async () => apply(await rules.deleteComponent(await components(), id))).catch(reason),

    async PickBoardComponentIcon() {
      const file = await d.pickFile('.svg,.png,.jpg,.jpeg,.webp');
      if (!file) return {};
      try {
        const { maxIconBytes } = await rules.limits();
        if (file.size > maxIconBytes) {
          return { error: `the image is ${file.size >> 10} KB; the limit is ${maxIconBytes >> 10} KB` };
        }
        const res = await rules.icon(new Uint8Array(await file.arrayBuffer()));
        if (res.icon && res.url) await store.set(ICON_PREFIX + res.icon, res.url);
        return res;
      } catch (e) {
        return { error: reason(e) };
      }
    },
  };
}
