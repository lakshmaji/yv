// gzip for the board snapshot, a slice at a time. WebKit compresses whatever a
// CompressionStream is given on the thread that writes it, so the data
// directory written in one go froze the board for ~250ms after each change.

/** How much is compressed between chances to paint. */
const SLICE = 1 << 20;

export async function gzip(data: Uint8Array<ArrayBuffer>, slice = SLICE): Promise<Blob> {
  const stream = new CompressionStream('gzip');
  const compressed = new Response(stream.readable).arrayBuffer();
  const writer = stream.writable.getWriter();
  for (let i = 0; i < data.length; i += slice) {
    await writer.write(data.subarray(i, i + slice));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await writer.close();
  return new Blob([await compressed], { type: 'application/x-gzip' });
}
