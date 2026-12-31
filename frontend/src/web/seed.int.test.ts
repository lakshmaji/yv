import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchDatabase } from './seed';

afterEach(() => vi.unstubAllGlobals());

describe('fetchDatabase', () => {
  it.each([
    { name: 'hands over what the server has, as base64', status: 200, want: 'AQID' },
    { name: 'is empty where the server does not have it', status: 404, want: '' },
  ])('$name', async ({ status, want }) => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return new Response(new Uint8Array([1, 2, 3]), { status });
    });
    expect(await fetchDatabase('./empty-board.pgdata')).toBe(want);
    expect(asked).toEqual(['./empty-board.pgdata']);
  });

  // The web host catches this and lets the browser create the database.
  it('fails when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await expect(fetchDatabase('./empty-board.pgdata')).rejects.toThrow('offline');
  });
});
