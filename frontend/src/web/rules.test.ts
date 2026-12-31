import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRules, fetchModule, type Call } from './rules';

const answering = (answer: string): Call => () => answer;

describe('fetchModule', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const built = (how: string) => ({ how }) as unknown as WebAssembly.WebAssemblyInstantiatedSource;

  it.each<{ name: string; status: number; streams: boolean; how?: string; error?: RegExp }>([
    { name: 'compiles while it downloads', status: 200, streams: true, how: 'streamed' },
    { name: 'compiles the bytes where a server mislabels the file', status: 200, streams: false, how: 'from bytes' },
    { name: 'says so when the file is not there', status: 404, streams: true, error: /404/ },
  ])('$name', async ({ status, streams, how, error }) => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array([1, 2]), { status }));
    vi.spyOn(WebAssembly, 'instantiateStreaming').mockImplementation(async () => {
      if (!streams) throw new TypeError('wrong MIME type');
      return built('streamed');
    });
    let compiled = 0;
    vi.spyOn(WebAssembly, 'instantiate').mockImplementation((async (bytes: ArrayBuffer) => {
      compiled = bytes.byteLength;
      return built('from bytes');
    }) as never);

    const module = fetchModule('./board.wasm', {});
    if (error) {
      await expect(module).rejects.toThrow(error);
      return;
    }
    expect(await module).toEqual({ how });
    expect(compiled).toBe(streams ? 0 : 2);
  });
});

describe('createRules', () => {
  it.each<{ name: string; op: 'parse' | 'icon'; answer: string; want: object }>([
    { name: 'a failure where errors are listed joins the list', op: 'parse', answer: '{"error":"boom"}', want: { errors: ['boom'] } },
    { name: 'a failure where one error is named stays', op: 'icon', answer: '{"error":"boom"}', want: { error: 'boom' } },
    { name: 'an answer passes through', op: 'parse', answer: '{"path":"p"}', want: { path: 'p' } },
  ])('$name', async ({ op, answer, want }) => {
    const rules = createRules(async () => answering(answer));
    expect(await rules[op](new Uint8Array())).toEqual(want);
  });

  it('loads once, and again after a download that failed', async () => {
    let loads = 0;
    const rules = createRules(async () => {
      if (++loads === 1) throw new Error('offline');
      return answering('{"maxFileBytes":1,"maxIconBytes":2}');
    });
    await expect(rules.limits()).rejects.toThrow('offline');
    await expect(rules.limits()).resolves.toEqual({ maxFileBytes: 1, maxIconBytes: 2 });
    await rules.limits();
    expect(loads).toBe(2);
  });
});
