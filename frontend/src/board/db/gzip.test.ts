import { describe, expect, it } from 'vitest';
import { gzip } from './gzip';

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31) % 251);
const gunzip = async (b: Blob) =>
  new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

describe('gzip in slices', () => {
  const cases: { name: string; size: number }[] = [
    { name: 'nothing', size: 0 },
    { name: 'less than a slice', size: 5 },
    { name: 'exactly a slice', size: 8 },
    { name: 'several slices and a bit', size: 35 },
  ];
  it.each(cases)('$name', async ({ size }) => {
    const out = await gzip(bytes(size), 8);
    expect(out.type).toBe('application/x-gzip');
    expect(await gunzip(out)).toEqual(bytes(size));
  });
});
