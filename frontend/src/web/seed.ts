// The empty database a first visit starts from, made at build time by
// scripts/make-empty-board.ts and handed over as the base64 the port speaks.

/** "" where the server does not have it: the browser then creates its own. */
export async function fetchDatabase(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) return '';
  // Loaded here, or the page would wait for PGlite before it could draw.
  const { blobToBase64 } = await import('../board/db/client');
  return blobToBase64(await res.blob());
}
