// The desktop's Go rules in the browser (internal/board/wasmapi), loaded the
// first time they are needed: a visitor who never imports or exports does not
// download them.
import type { Board, BoardImportResult, CustomComponent, IconPick } from '../types';

/** What cmd/boardwasm puts on the page: an operation and its bytes in, JSON out. */
export type Call = (op: string, payload: Uint8Array) => string;

export interface ComponentChange {
  /** The list to store; null when errors says why nothing changed. */
  list?: CustomComponent[] | null;
  released?: string;
  errors?: string[];
}

export interface Rules {
  limits(): Promise<{ maxFileBytes: number; maxIconBytes: number }>;
  parse(file: Uint8Array): Promise<BoardImportResult>;
  marshal(board: Board): Promise<{ yaml?: string; fileName?: string; error?: string }>;
  icon(image: Uint8Array): Promise<IconPick>;
  saveComponent(list: CustomComponent[], component: CustomComponent, icons: string[]): Promise<ComponentChange>;
  deleteComponent(list: CustomComponent[], id: string): Promise<ComponentChange>;
}

export function createRules(load: () => Promise<Call>): Rules {
  let loading: Promise<Call> | undefined;
  const started = () =>
    (loading ??= load().catch((e: unknown) => {
      loading = undefined; // the next use tries the download again
      throw e;
    }));

  const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
  const call = async <T>(op: string, payload: Uint8Array = new Uint8Array()) =>
    JSON.parse((await started())(op, payload)) as T & { error?: string };
  // The answers that report in a list would hide a plain {error}.
  const listed = async <T extends { errors?: string[] }>(op: string, payload: Uint8Array): Promise<T> => {
    const res = await call<T>(op, payload);
    return res.error ? ({ errors: [res.error] } as T) : res;
  };

  return {
    limits: () => call('limits'),
    parse: (file) => listed<BoardImportResult>('parse', file),
    marshal: (board) => call('marshal', bytes(board)),
    icon: (image) => call('icon', image),
    saveComponent: (list, component, icons) =>
      listed<ComponentChange>('saveComponent', bytes({ list, component, icons })),
    deleteComponent: (list, id) => listed<ComponentChange>('deleteComponent', bytes({ list, id })),
  };
}

interface GoRuntime {
  importObject: WebAssembly.Imports;
  run(instance: WebAssembly.Instance): Promise<void>;
}

/**
 * Starts the module. wasm_exec.js, Go's own loader from the toolchain that
 * built it, must have run first.
 */
export async function startRules(
  instantiate: (imports: WebAssembly.Imports) => Promise<WebAssembly.WebAssemblyInstantiatedSource>,
): Promise<Call> {
  const page = globalThis as unknown as { Go: new () => GoRuntime; yvBoard?: Call };
  const go = new page.Go();
  const { instance } = await instantiate(go.importObject);
  // Never resolves: the program waits to be called. It sets yvBoard first.
  void go.run(instance);
  if (!page.yvBoard) throw new Error('the board rules did not start');
  return page.yvBoard;
}

/** Compiles while downloading, or after it where a server mislabels the file. */
export async function fetchModule(
  url: string,
  imports: WebAssembly.Imports,
): Promise<WebAssembly.WebAssemblyInstantiatedSource> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not download the board rules (${res.status})`);
  const spare = res.clone();
  return WebAssembly.instantiateStreaming(res, imports).catch(async () =>
    WebAssembly.instantiate(await spare.arrayBuffer(), imports),
  );
}
